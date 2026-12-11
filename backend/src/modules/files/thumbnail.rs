use std::{
    fmt::Write as _,
    path::Path,
    sync::{
        Arc,
        atomic::{AtomicU64, Ordering},
    },
    time::Duration,
};

use axum::{
    body::Body,
    http::{HeaderValue, StatusCode, header},
    response::Response,
};
use tokio::process::Command;
use tokio::sync::Mutex;
use tokio_util::io::ReaderStream;
use tracing::{debug, info};

use sha2::{Digest, Sha256};

use crate::config::Config;
use crate::core::error::AppError;
use crate::state::AppState;

use super::path::io_error;

const THUMBNAIL_CACHE_DIR: &str = "thumbnails";
const THUMBNAIL_CACHE_CONTROL: &str = "public, max-age=86400";
const THUMBNAIL_CLEANUP_INTERVAL: u64 = 8;
const THUMBNAIL_CLEANUP_MIN_AGE: Duration = Duration::from_secs(60);
const THUMBNAIL_FAILURE_TTL: Duration = Duration::from_secs(3600);

static THUMBNAIL_GENERATIONS: AtomicU64 = AtomicU64::new(0);

const VIDEO_EXTENSIONS: &[&str] = &["mp4", "webm", "mkv", "mov", "avi", "m4v", "ogv"];
const IMAGE_EXTENSIONS: &[&str] = &["jpg", "jpeg", "png", "webp", "gif", "bmp", "tiff"];
const PDF_EXTENSIONS: &[&str] = &["pdf"];

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum ThumbnailKind {
    Video,
    Image,
    Pdf,
}

impl ThumbnailKind {
    pub(super) fn from_extension(extension: Option<&str>) -> Option<Self> {
        let extension = extension?.to_ascii_lowercase();
        if VIDEO_EXTENSIONS.iter().any(|value| *value == extension) {
            Some(Self::Video)
        } else if IMAGE_EXTENSIONS.iter().any(|value| *value == extension) {
            Some(Self::Image)
        } else if PDF_EXTENSIONS.iter().any(|value| *value == extension) {
            Some(Self::Pdf)
        } else {
            None
        }
    }

    pub(super) fn as_str(self) -> &'static str {
        match self {
            Self::Video => "video",
            Self::Image => "image",
            Self::Pdf => "pdf",
        }
    }
}

pub(super) struct Thumbnail {
    pub(super) path: std::path::PathBuf,
    pub(super) etag: String,
}

pub(super) fn cache_dir(config: &Config) -> std::path::PathBuf {
    config.cache_dir().join(THUMBNAIL_CACHE_DIR)
}

fn hash_key(input: &str) -> String {
    let digest = Sha256::digest(input.as_bytes());
    let bytes: &[u8] = digest.as_ref();
    let mut hex = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        let _ = write!(hex, "{byte:02x}");
    }
    hex
}

fn accepts(kind: ThumbnailKind, extension: Option<&str>) -> bool {
    ThumbnailKind::from_extension(extension).is_some_and(|value| value == kind)
}

enum GenerationError {
    Timeout,
    NoOutput,
    Failure(String),
}

impl From<GenerationError> for AppError {
    fn from(err: GenerationError) -> Self {
        match err {
            GenerationError::Timeout => {
                AppError::Unavailable("thumbnail generation timed out".to_string())
            }
            GenerationError::NoOutput => {
                AppError::Unavailable("thumbnail generation produced no output".to_string())
            }
            GenerationError::Failure(message) => AppError::Unavailable(message),
        }
    }
}

async fn run(
    kind: ThumbnailKind,
    real: &Path,
    output: &Path,
    seek: Option<&str>,
    width: u32,
    timeout: Duration,
) -> Result<(), GenerationError> {
    let result = match kind {
        ThumbnailKind::Pdf => {
            tokio::time::timeout(
                timeout,
                Command::new("pdftoppm")
                    .args(["-jpeg", "-singlefile", "-f", "1", "-l", "1", "-scale-to"])
                    .arg(width.to_string())
                    .arg(real)
                    .arg(output)
                    .kill_on_drop(true)
                    .stdout(std::process::Stdio::null())
                    .output(),
            )
            .await
        }
        ThumbnailKind::Video | ThumbnailKind::Image => {
            let mut command = Command::new("ffmpeg");
            command.args(["-y", "-loglevel", "error"]);
            if let Some(seek) = seek {
                command.args(["-ss", seek]);
            }
            command.arg("-i").arg(real);
            let scale = format!("scale={width}:-2");
            command.args(["-an", "-frames:v", "1", "-vf"]);
            command.arg(&scale);
            command.args(["-q:v", "5", "-threads", "1", "-update", "1", "-f", "image2"]);
            command.arg(output);
            command.kill_on_drop(true);
            command.stdout(std::process::Stdio::null());
            tokio::time::timeout(timeout, command.output()).await
        }
    };

    let output_result = result.map_err(|_| GenerationError::Timeout)?;
    let output = output_result.map_err(|err| {
        GenerationError::Failure(format!("thumbnail generation failed: {err}"))
    })?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let lines: Vec<&str> = stderr
            .lines()
            .map(str::trim)
            .filter(|line| !line.is_empty())
            .collect();
        let detail = lines[lines.len().saturating_sub(4)..].join(" | ");
        return Err(GenerationError::Failure(format!(
            "thumbnail generation failed: {detail}"
        )));
    }

    Ok(())
}

async fn verify(output: &Path) -> Result<(), GenerationError> {
    let metadata = tokio::fs::metadata(output)
        .await
        .map_err(|_| GenerationError::NoOutput)?;
    if metadata.len() == 0 {
        return Err(GenerationError::NoOutput);
    }

    Ok(())
}

async fn render(
    kind: ThumbnailKind,
    real: &Path,
    output: &Path,
    seek: Option<&str>,
    width: u32,
    timeout: Duration,
) -> Result<(), GenerationError> {
    run(kind, real, output, seek, width, timeout).await?;
    verify(output).await
}

pub(super) async fn generate(
    state: &AppState,
    kind: ThumbnailKind,
    real: &Path,
) -> Result<Thumbnail, AppError> {
    let metadata = tokio::fs::metadata(real).await.map_err(|err| io_error(err, real))?;
    if metadata.is_dir() {
        return Err(AppError::NotFound(format!("not a file: {}", real.display())));
    }

    if !accepts(kind, real.extension().and_then(|ext| ext.to_str())) {
        return Err(AppError::NotFound(format!(
            "unsupported extension for {}: {}",
            kind.as_str(),
            real.display()
        )));
    }

    let modified = metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::SystemTime::UNIX_EPOCH).ok());
    let mtime_secs = modified.as_ref().map(|value| value.as_secs()).unwrap_or(0);
    let mtime_nanos = modified.as_ref().map(|value| value.subsec_nanos()).unwrap_or(0);
    let width = state.config().thumb_width;
    let key_input = format!(
        "{}|{}|{}|{}|{}",
        real.to_string_lossy(),
        mtime_secs,
        mtime_nanos,
        metadata.len(),
        width
    );
    let key = hash_key(&key_input);
    let dir = cache_dir(state.config());
    let cache_file = dir.join(format!("{key}.jpg"));
    let fail_file = dir.join(format!("{key}.fail"));

    let lock = {
        let mut locks = state.thumbnail_locks().lock().await;
        locks
            .entry(key.clone())
            .or_insert_with(|| Arc::new(Mutex::new(())))
            .clone()
    };

    let result = {
        let _guard = lock.lock().await;
        render_cached(state, kind, real, &key, &dir, &cache_file, &fail_file).await
    };

    drop(lock);
    release_key(state, &key).await;
    result
}

async fn render_cached(
    state: &AppState,
    kind: ThumbnailKind,
    real: &Path,
    key: &str,
    dir: &Path,
    cache_file: &Path,
    fail_file: &Path,
) -> Result<Thumbnail, AppError> {
    if tokio::fs::metadata(cache_file).await.is_ok() {
        debug!(kind = kind.as_str(), "thumbnail cache hit");
        return Ok(thumbnail_result(cache_file, key));
    }

    if let Some(message) = failure_message(fail_file).await {
        return Err(AppError::Unavailable(message));
    }

    let started = std::time::Instant::now();
    let result = render_miss(state, kind, real, key, dir, cache_file, fail_file).await;
    let outcome = if result.is_ok() { "ok" } else { "error" };
    info!(
        kind = kind.as_str(),
        duration_ms = started.elapsed().as_millis() as u64,
        result = outcome,
        "thumbnail cache miss"
    );
    result
}

async fn render_miss(
    state: &AppState,
    kind: ThumbnailKind,
    real: &Path,
    key: &str,
    dir: &Path,
    cache_file: &Path,
    fail_file: &Path,
) -> Result<Thumbnail, AppError> {
    let width = state.config().thumb_width;
    let timeout = state.config().thumb_timeout;
    let cache_limit = state.config().thumb_cache_limit_bytes;

    let _permit = state
        .thumbnail_semaphore()
        .acquire()
        .await
        .map_err(|_| AppError::Unavailable("thumbnail semaphore unavailable".to_string()))?;

    let pdf_prefix = dir.join(format!("{key}.tmp"));
    let tmp_file = match kind {
        ThumbnailKind::Pdf => dir.join(format!("{key}.tmp.jpg")),
        ThumbnailKind::Video | ThumbnailKind::Image => dir.join(format!("{key}.jpg.tmp")),
    };

    let result = match kind {
        ThumbnailKind::Pdf => {
            match run(kind, real, &pdf_prefix, None, width, timeout).await {
                Ok(()) => verify(&tmp_file).await,
                Err(err) => Err(err),
            }
        }
        ThumbnailKind::Video => {
            match render(kind, real, &tmp_file, Some("0.1"), width, timeout).await {
                Ok(()) => Ok(()),
                Err(GenerationError::NoOutput) => {
                    let _ = tokio::fs::remove_file(&tmp_file).await;
                    render(kind, real, &tmp_file, Some("0"), width, timeout).await
                }
                Err(err) => Err(err),
            }
        }
        ThumbnailKind::Image => render(kind, real, &tmp_file, None, width, timeout).await,
    };

    if let Err(err) = result {
        let _ = tokio::fs::remove_file(&tmp_file).await;
        record_failure(fail_file, &err).await;
        return Err(err.into());
    }

    if let Err(err) = tokio::fs::rename(&tmp_file, cache_file).await {
        let _ = tokio::fs::remove_file(&tmp_file).await;
        return Err(io_error(err, cache_file));
    }

    let _ = tokio::fs::remove_file(fail_file).await;

    if THUMBNAIL_GENERATIONS
        .fetch_add(1, Ordering::Relaxed)
        .wrapping_add(1)
        .is_multiple_of(THUMBNAIL_CLEANUP_INTERVAL)
    {
        let dir = dir.to_path_buf();
        drop(tokio::spawn(async move {
            let _ = prune_cache(&dir, cache_limit).await;
        }));
    }

    Ok(thumbnail_result(cache_file, key))
}

fn thumbnail_result(path: &Path, key: &str) -> Thumbnail {
    Thumbnail {
        path: path.to_path_buf(),
        etag: format!("\"{key}\""),
    }
}

async fn failure_message(path: &Path) -> Option<String> {
    let metadata = tokio::fs::metadata(path).await.ok()?;
    let age = metadata.modified().ok()?.elapsed().ok()?;
    if age > THUMBNAIL_FAILURE_TTL {
        let _ = tokio::fs::remove_file(path).await;
        return None;
    }

    let message = tokio::fs::read_to_string(path).await.unwrap_or_default();
    Some(if message.trim().is_empty() {
        "thumbnail generation failed recently".to_string()
    } else {
        message
    })
}

async fn record_failure(path: &Path, err: &GenerationError) {
    let message = match err {
        GenerationError::Timeout => "thumbnail generation timed out".to_string(),
        GenerationError::NoOutput => "thumbnail generation produced no output".to_string(),
        GenerationError::Failure(message) => message.clone(),
    };
    let _ = tokio::fs::write(path, message).await;
}

async fn release_key(state: &AppState, key: &str) {
    let mut locks = state.thumbnail_locks().lock().await;
    if locks.get(key).is_some_and(|entry| Arc::strong_count(entry) == 1) {
        locks.remove(key);
    }
}

async fn prune_cache(dir: &Path, limit_bytes: u64) -> Result<(), AppError> {
    let mut entries = tokio::fs::read_dir(dir).await.map_err(|err| io_error(err, dir))?;
    let mut files: Vec<(std::time::SystemTime, u64, std::path::PathBuf)> = Vec::new();
    let mut total = 0u64;

    while let Ok(Some(entry)) = entries.next_entry().await {
        let metadata = match entry.metadata().await {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };
        if !metadata.is_file() {
            continue;
        }
        let size = metadata.len();
        total += size;
        files.push((
            metadata.modified().unwrap_or(std::time::SystemTime::UNIX_EPOCH),
            size,
            entry.path(),
        ));
    }

    if total <= limit_bytes {
        return Ok(());
    }

    files.sort_by_key(|file| file.0);
    let now = std::time::SystemTime::now();
    for (modified, size, path) in files {
        if total <= limit_bytes {
            break;
        }
        if now.duration_since(modified).unwrap_or_default() < THUMBNAIL_CLEANUP_MIN_AGE {
            continue;
        }
        if tokio::fs::remove_file(&path).await.is_ok() {
            total = total.saturating_sub(size);
        }
    }

    Ok(())
}

pub(super) fn response(
    thumbnail: &Thumbnail,
    if_none_match: Option<&str>,
) -> Result<Response, AppError> {
    let etag = thumbnail.etag.as_str();
    let cache_control = HeaderValue::from_str(THUMBNAIL_CACHE_CONTROL)
        .map_err(|_| AppError::Internal("invalid cache control header".to_string()))?;

    if if_none_match.is_some_and(|value| value == etag) {
        let response = Response::builder()
            .status(StatusCode::NOT_MODIFIED)
            .header(header::ETAG, etag)
            .header(header::CACHE_CONTROL, &cache_control)
            .header(
                header::X_CONTENT_TYPE_OPTIONS,
                HeaderValue::from_static("nosniff"),
            )
            .body(Body::empty())
            .map_err(|err| AppError::Internal(format!("failed to build response: {err}")))?;
        return Ok(response);
    }

    let file =
        std::fs::File::open(&thumbnail.path).map_err(|err| io_error(err, &thumbnail.path))?;
    let content_length = file
        .metadata()
        .map_err(|err| io_error(err, &thumbnail.path))?
        .len();
    let body = Body::from_stream(ReaderStream::new(tokio::fs::File::from_std(file)));
    let content_length = HeaderValue::from_str(&content_length.to_string())
        .map_err(|_| AppError::Internal("invalid content length header".to_string()))?;

    let response = Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, HeaderValue::from_static("image/jpeg"))
        .header(header::CONTENT_LENGTH, content_length)
        .header(header::CACHE_CONTROL, cache_control)
        .header(header::ETAG, etag)
        .header(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        )
        .body(body)
        .map_err(|err| AppError::Internal(format!("failed to build response: {err}")))?;

    Ok(response)
}
