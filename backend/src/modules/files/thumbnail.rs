use std::{
    path::Path,
    sync::atomic::{AtomicU64, Ordering},
    time::Duration,
};

use axum::{
    body::Body,
    http::{HeaderValue, StatusCode, header},
    response::Response,
};
use tokio::process::Command;
use tokio::time::timeout;
use tokio_util::io::ReaderStream;

use sha2::{Digest, Sha256};

use crate::config::Config;
use crate::core::error::AppError;
use crate::state::AppState;

use super::path::io_error;

const THUMBNAIL_WIDTH: u32 = 320;
const THUMBNAIL_CACHE_DIR: &str = "thumbnails";
const THUMBNAIL_CACHE_LIMIT_BYTES: u64 = 512 * 1024 * 1024;
const THUMBNAIL_CACHE_CONTROL: &str = "public, max-age=86400";
const THUMBNAIL_CLEANUP_INTERVAL: u64 = 8;
const THUMBNAIL_CLEANUP_MIN_AGE: Duration = Duration::from_secs(60);
const THUMBNAIL_TIMEOUT: Duration = Duration::from_secs(15);

static THUMBNAIL_GENERATIONS: AtomicU64 = AtomicU64::new(0);

const VIDEO_EXTENSIONS: &[&str] = &["mp4", "webm", "mkv", "mov", "avi", "m4v", "ogv"];
const IMAGE_EXTENSIONS: &[&str] = &["jpg", "jpeg", "png", "webp", "gif", "bmp", "tiff"];
const PDF_EXTENSIONS: &[&str] = &["pdf"];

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
        hex.push_str(&format!("{byte:02x}"));
    }
    hex
}

fn accepts(kind: &str, extension: Option<&str>) -> bool {
    let extension = extension.unwrap_or_default().to_ascii_lowercase();
    match kind {
        "video" => VIDEO_EXTENSIONS.iter().any(|value| *value == extension),
        "image" => IMAGE_EXTENSIONS.iter().any(|value| *value == extension),
        "pdf" => PDF_EXTENSIONS.iter().any(|value| *value == extension),
        _ => false,
    }
}

async fn run(
    kind: &str,
    real: &Path,
    output: &Path,
    seek: Option<&str>,
) -> Result<(), AppError> {
    let result = if kind == "pdf" {
        timeout(
            THUMBNAIL_TIMEOUT,
            Command::new("pdftoppm")
                .args(["-jpeg", "-singlefile", "-f", "1", "-l", "1", "-scale-to", "320"])
                .arg(real)
                .arg(output)
                .kill_on_drop(true)
                .stdout(std::process::Stdio::null())
                .output(),
        )
        .await
    } else {
        let mut command = Command::new("ffmpeg");
        command.args(["-y", "-loglevel", "error"]);
        if let Some(seek) = seek {
            command.args(["-ss", seek]);
        }
        command.arg("-i").arg(real);
        command.args([
            "-an", "-frames:v", "1", "-vf", "scale=320:-2", "-q:v", "5", "-threads", "1",
            "-update", "1", "-f", "image2",
        ]);
        command.arg(output);
        command.kill_on_drop(true);
        command.stdout(std::process::Stdio::null());
        timeout(THUMBNAIL_TIMEOUT, command.output()).await
    };

    let output_result = result
        .map_err(|_| AppError::Unavailable("thumbnail generation timed out".to_string()))?;
    let output = output_result
        .map_err(|err| AppError::Internal(format!("thumbnail generation failed: {err}")))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let lines: Vec<&str> = stderr
            .lines()
            .map(str::trim)
            .filter(|line| !line.is_empty())
            .collect();
        let detail = lines[lines.len().saturating_sub(4)..].join(" | ");
        return Err(AppError::Unavailable(format!(
            "thumbnail generation failed: {detail}"
        )));
    }

    Ok(())
}

async fn verify(output: &Path) -> Result<(), AppError> {
    let metadata = tokio::fs::metadata(output)
        .await
        .map_err(|_| AppError::Unavailable("thumbnail generation produced no output".to_string()))?;
    if metadata.len() == 0 {
        return Err(AppError::Unavailable(
            "thumbnail generation produced an empty file".to_string(),
        ));
    }

    Ok(())
}

async fn render(
    kind: &str,
    real: &Path,
    output: &Path,
    seek: Option<&str>,
) -> Result<(), AppError> {
    run(kind, real, output, seek).await?;
    verify(output).await
}

pub(super) async fn generate(
    state: &AppState,
    kind: &str,
    real: &Path,
) -> Result<Thumbnail, AppError> {
    let metadata = tokio::fs::metadata(real).await.map_err(|err| io_error(err, real))?;
    if metadata.is_dir() {
        return Err(AppError::NotFound(format!("not a file: {}", real.display())));
    }

    if !accepts(kind, real.extension().and_then(|ext| ext.to_str())) {
        return Err(AppError::NotFound(format!(
            "unsupported extension for {kind}: {}",
            real.display()
        )));
    }

    let modified = metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::SystemTime::UNIX_EPOCH).ok());
    let mtime_secs = modified.as_ref().map(|value| value.as_secs()).unwrap_or(0);
    let mtime_nanos = modified.as_ref().map(|value| value.subsec_nanos()).unwrap_or(0);
    let key_input = format!(
        "{}|{}|{}|{}|{}",
        real.to_string_lossy(),
        mtime_secs,
        mtime_nanos,
        metadata.len(),
        THUMBNAIL_WIDTH
    );
    let key = hash_key(&key_input);
    let dir = cache_dir(state.config());
    let cache_file = dir.join(format!("{key}.jpg"));

    if cache_file.exists() {
        return Ok(Thumbnail {
            path: cache_file,
            etag: format!("\"{key}\""),
        });
    }

    let _guard = state
        .thumbnail_semaphore()
        .acquire()
        .await
        .map_err(|_| AppError::Unavailable("thumbnail semaphore unavailable".to_string()))?;

    let pdf_prefix = dir.join(format!("{key}.tmp"));
    let tmp_file = if kind == "pdf" {
        dir.join(format!("{key}.tmp.jpg"))
    } else {
        dir.join(format!("{key}.jpg.tmp"))
    };

    let result = if kind == "pdf" {
        match run("pdf", real, &pdf_prefix, None).await {
            Ok(()) => verify(&tmp_file).await,
            Err(err) => Err(err),
        }
    } else if kind == "video" {
        match render("video", real, &tmp_file, Some("0.1")).await {
            Ok(()) => Ok(()),
            Err(_) => {
                let _ = tokio::fs::remove_file(&tmp_file).await;
                render("video", real, &tmp_file, Some("0")).await
            }
        }
    } else {
        render("image", real, &tmp_file, None).await
    };

    if let Err(err) = result {
        let _ = tokio::fs::remove_file(&tmp_file).await;
        return Err(err);
    }

    if let Err(err) = tokio::fs::rename(&tmp_file, &cache_file).await {
        let _ = tokio::fs::remove_file(&tmp_file).await;
        return Err(io_error(err, &cache_file));
    }

    if THUMBNAIL_GENERATIONS
        .fetch_add(1, Ordering::Relaxed)
        .wrapping_add(1)
        .is_multiple_of(THUMBNAIL_CLEANUP_INTERVAL)
    {
        let dir = dir.clone();
        drop(tokio::spawn(async move {
            let _ = cleanup(&dir).await;
        }));
    }

    Ok(Thumbnail {
        path: cache_file,
        etag: format!("\"{key}\""),
    })
}

async fn cleanup(dir: &Path) -> Result<(), AppError> {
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

    if total <= THUMBNAIL_CACHE_LIMIT_BYTES {
        return Ok(());
    }

    files.sort_by_key(|file| file.0);
    let now = std::time::SystemTime::now();
    for (modified, size, path) in files {
        if total <= THUMBNAIL_CACHE_LIMIT_BYTES {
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
    let etag = thumbnail.etag.clone();
    let cache_control = HeaderValue::from_str(THUMBNAIL_CACHE_CONTROL)
        .map_err(|_| AppError::Internal("invalid cache control header".to_string()))?;

    if if_none_match.is_some_and(|value| value == etag) {
        let response = Response::builder()
            .status(StatusCode::NOT_MODIFIED)
            .header(header::ETAG, &etag)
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
        .header(header::ETAG, &etag)
        .header(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        )
        .body(body)
        .map_err(|err| AppError::Internal(format!("failed to build response: {err}")))?;

    Ok(response)
}
