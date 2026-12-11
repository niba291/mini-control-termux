use std::{
    fmt::Write as _,
    path::Path,
    sync::Arc,
    time::Duration,
};

use axum::{
    body::Body,
    http::{HeaderValue, StatusCode, header},
    response::Response,
};
use tokio::process::Command;
use tokio::sync::{Mutex, OwnedMutexGuard};
use tokio_util::io::ReaderStream;
use tracing::{debug, info, warn};

use sha2::{Digest, Sha256};

use crate::config::Config;
use crate::core::error::AppError;
use crate::state::{AppState, ThumbnailLocks};

use super::path::io_error;

const THUMBNAIL_CACHE_DIR: &str = "thumbnails";
const THUMBNAIL_CACHE_CONTROL: &str = "public, max-age=86400";
const THUMBNAIL_CLEANUP_MIN_AGE: Duration = Duration::from_secs(60);
const THUMBNAIL_FAILURE_TTL: Duration = Duration::from_secs(3600);
const THUMBNAIL_TRANSIENT_TTL: Duration = Duration::from_secs(60);
const THUMBNAIL_TMP_TTL: Duration = Duration::from_secs(300);
const THUMBNAIL_PRUNE_INTERVAL: Duration = Duration::from_secs(600);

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
        let extension = extension?;
        let matches = |candidates: &[&str]| {
            candidates
                .iter()
                .any(|candidate| candidate.eq_ignore_ascii_case(extension))
        };

        if matches(VIDEO_EXTENSIONS) {
            Some(Self::Video)
        } else if matches(IMAGE_EXTENSIONS) {
            Some(Self::Image)
        } else if matches(PDF_EXTENSIONS) {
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
    Transient(String),
    NoOutput,
    Failure(String),
}

impl GenerationError {
    fn is_transient(&self) -> bool {
        matches!(self, Self::Timeout | Self::Transient(_))
    }

    fn message(&self) -> String {
        match self {
            Self::Timeout => "thumbnail generation timed out".to_string(),
            Self::Transient(message) => message.clone(),
            Self::NoOutput => "thumbnail generation produced no output".to_string(),
            Self::Failure(message) => message.clone(),
        }
    }
}

impl From<GenerationError> for AppError {
    fn from(err: GenerationError) -> Self {
        AppError::Unavailable(err.message())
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
            let scale = format!("scale=min(iw\\,{width}):-2");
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
        warn!(error = %err, "thumbnail command failed to start");
        GenerationError::Transient("thumbnail generation temporarily unavailable".to_string())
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

    let lock = {
        let mut locks = state
            .thumbnail_locks()
            .lock()
            .unwrap_or_else(|err| err.into_inner());
        locks
            .entry(key.clone())
            .or_insert_with(|| Arc::new(Mutex::new(())))
            .clone()
    };

    let mut in_flight = InFlight {
        locks: state.thumbnail_locks().clone(),
        key: key.clone(),
        guard: None,
    };
    in_flight.guard = Some(lock.lock_owned().await);

    render_cached(state, kind, real, &key, &dir).await
}

struct InFlight {
    locks: ThumbnailLocks,
    key: String,
    guard: Option<OwnedMutexGuard<()>>,
}

impl Drop for InFlight {
    fn drop(&mut self) {
        drop(self.guard.take());
        let mut locks = self
            .locks
            .lock()
            .unwrap_or_else(|err| err.into_inner());
        if locks
            .get(&self.key)
            .is_some_and(|entry| Arc::strong_count(entry) == 1)
        {
            locks.remove(&self.key);
        }
    }
}

struct CachePaths<'a> {
    cache: &'a Path,
    fail: &'a Path,
    retry: &'a Path,
}

async fn render_cached(
    state: &AppState,
    kind: ThumbnailKind,
    real: &Path,
    key: &str,
    dir: &Path,
) -> Result<Thumbnail, AppError> {
    let cache_file = dir.join(format!("{key}.jpg"));
    let fail_file = dir.join(format!("{key}.fail"));
    let retry_file = dir.join(format!("{key}.retry"));

    if tokio::fs::metadata(&cache_file).await.is_ok() {
        debug!(kind = kind.as_str(), "thumbnail cache hit");
        return Ok(thumbnail_result(&cache_file, key));
    }

    if let Some(message) = failure_message(&fail_file).await {
        return Err(AppError::Unavailable(message));
    }

    if let Some(message) = retry_message(&retry_file).await {
        return Err(AppError::Unavailable(message));
    }

    let started = std::time::Instant::now();
    let paths = CachePaths {
        cache: &cache_file,
        fail: &fail_file,
        retry: &retry_file,
    };
    let result = render_miss(state, kind, real, key, dir, paths).await;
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
    paths: CachePaths<'_>,
) -> Result<Thumbnail, AppError> {
    let width = state.config().thumb_width;
    let timeout = state.config().thumb_timeout;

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
        record_failure(paths.fail, paths.retry, &err).await;
        return Err(err.into());
    }

    if let Err(err) = tokio::fs::rename(&tmp_file, paths.cache).await {
        let _ = tokio::fs::remove_file(&tmp_file).await;
        return Err(io_error(err, paths.cache));
    }

    let _ = tokio::fs::remove_file(paths.fail).await;
    let _ = tokio::fs::remove_file(paths.retry).await;

    Ok(thumbnail_result(paths.cache, key))
}

fn thumbnail_result(path: &Path, key: &str) -> Thumbnail {
    Thumbnail {
        path: path.to_path_buf(),
        etag: format!("\"{key}\""),
    }
}

async fn marker_message(path: &Path, ttl: Duration) -> Option<String> {
    let metadata = tokio::fs::metadata(path).await.ok()?;
    let age = metadata.modified().ok()?.elapsed().ok()?;
    if age > ttl {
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

async fn failure_message(path: &Path) -> Option<String> {
    marker_message(path, THUMBNAIL_FAILURE_TTL).await
}

async fn retry_message(path: &Path) -> Option<String> {
    marker_message(path, THUMBNAIL_TRANSIENT_TTL).await
}

async fn record_failure(fail_file: &Path, retry_file: &Path, err: &GenerationError) {
    let message = err.message();
    if err.is_transient() {
        let _ = tokio::fs::write(retry_file, message).await;
    } else {
        let _ = tokio::fs::write(fail_file, message).await;
    }
}

async fn prune_cache(dir: &Path, limit_bytes: u64) -> Result<(), AppError> {
    let mut entries = tokio::fs::read_dir(dir).await.map_err(|err| io_error(err, dir))?;
    let mut files: Vec<(std::time::SystemTime, u64, std::path::PathBuf)> = Vec::new();
    let mut total = 0u64;
    let now = std::time::SystemTime::now();

    while let Ok(Some(entry)) = entries.next_entry().await {
        let metadata = match entry.metadata().await {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };
        if !metadata.is_file() {
            continue;
        }
        let path = entry.path();
        let modified = metadata
            .modified()
            .unwrap_or(std::time::SystemTime::UNIX_EPOCH);
        let name = entry.file_name();
        let name = name.to_string_lossy();
        let marker_ttl = if name.ends_with(".fail") {
            Some(THUMBNAIL_FAILURE_TTL)
        } else if name.ends_with(".retry") {
            Some(THUMBNAIL_TRANSIENT_TTL)
        } else if name.ends_with(".tmp") || name.ends_with(".tmp.jpg") {
            Some(THUMBNAIL_TMP_TTL)
        } else {
            None
        };
        if marker_ttl.is_some_and(|ttl| now.duration_since(modified).unwrap_or_default() > ttl) {
            let _ = tokio::fs::remove_file(&path).await;
            continue;
        }
        let size = metadata.len();
        total += size;
        files.push((modified, size, path));
    }

    if total <= limit_bytes {
        return Ok(());
    }

    files.sort_by_key(|file| file.0);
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

pub(super) fn spawn_pruner(state: AppState) {
    drop(tokio::spawn(async move {
        loop {
            let dir = cache_dir(state.config());
            let limit = state.config().thumb_cache_limit_bytes;
            let _ = prune_cache(&dir, limit).await;
            tokio::time::sleep(THUMBNAIL_PRUNE_INTERVAL).await;
        }
    }));
}

fn if_none_match_matches(value: &str, etag: &str) -> bool {
    let etag = etag.strip_prefix("W/").unwrap_or(etag);
    value.split(',').map(str::trim).any(|candidate| {
        if candidate == "*" {
            return true;
        }
        candidate.strip_prefix("W/").unwrap_or(candidate) == etag
    })
}

pub(super) async fn response(
    thumbnail: &Thumbnail,
    if_none_match: Option<&str>,
) -> Result<Response, AppError> {
    let etag = thumbnail.etag.as_str();
    let cache_control = HeaderValue::from_str(THUMBNAIL_CACHE_CONTROL)
        .map_err(|_| AppError::Internal("invalid cache control header".to_string()))?;

    if if_none_match.is_some_and(|value| if_none_match_matches(value, etag)) {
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

    let file = tokio::fs::File::open(&thumbnail.path)
        .await
        .map_err(|err| io_error(err, &thumbnail.path))?;
    let content_length = file
        .metadata()
        .await
        .map_err(|err| io_error(err, &thumbnail.path))?
        .len();
    let body = Body::from_stream(ReaderStream::new(file));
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

#[cfg(test)]
mod tests {
    use super::{ThumbnailKind, if_none_match_matches};

    #[test]
    fn from_extension_is_case_insensitive() {
        assert!(matches!(
            ThumbnailKind::from_extension(Some("MP4")),
            Some(ThumbnailKind::Video)
        ));
        assert!(matches!(
            ThumbnailKind::from_extension(Some("JpEg")),
            Some(ThumbnailKind::Image)
        ));
        assert!(matches!(
            ThumbnailKind::from_extension(Some("PDF")),
            Some(ThumbnailKind::Pdf)
        ));
        assert!(ThumbnailKind::from_extension(Some("txt")).is_none());
        assert!(ThumbnailKind::from_extension(None).is_none());
    }

    #[test]
    fn if_none_match_accepts_lists_weak_tags_and_star() {
        assert!(if_none_match_matches("\"abc\"", "\"abc\""));
        assert!(if_none_match_matches("W/\"abc\"", "\"abc\""));
        assert!(if_none_match_matches("\"other\", \"abc\"", "\"abc\""));
        assert!(if_none_match_matches("*", "\"abc\""));
        assert!(!if_none_match_matches("\"other\"", "\"abc\""));
        assert!(!if_none_match_matches("\"abcd\"", "\"abc\""));
    }
}
