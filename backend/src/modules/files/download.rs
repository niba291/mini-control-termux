use std::{io::SeekFrom, path::Path};

use tokio::{
    fs::{self, File},
    io::{AsyncReadExt, AsyncSeekExt, Take},
};

use crate::core::error::AppError;

use super::{
    path::{io_error, resolve},
    range::ByteRange,
};

#[derive(Debug)]
pub struct DownloadOutcome {
    pub size: u64,
    pub content_type: &'static str,
    pub content_disposition: String,
    pub file: File,
}

pub async fn open(root: &Path, path: &str) -> Result<DownloadOutcome, AppError> {
    let requested = resolve(root, path);
    let file_path = fs::canonicalize(&requested)
        .await
        .map_err(|err| io_error(err, &requested))?;

    if !file_path.starts_with(root) {
        return Err(AppError::Forbidden(format!(
            "path outside the allowed root: {}",
            requested.display()
        )));
    }

    let metadata = fs::metadata(&file_path)
        .await
        .map_err(|err| io_error(err, &file_path))?;

    if metadata.is_dir() {
        return Err(AppError::BadRequest(format!(
            "not a file: {}",
            file_path.display()
        )));
    }

    let file = File::open(&file_path)
        .await
        .map_err(|err| io_error(err, &file_path))?;

    let content_type = content_type(&file_path);
    let name = file_path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| "download".to_string());

    Ok(DownloadOutcome {
        size: metadata.len(),
        content_type,
        content_disposition: content_disposition(
            &name,
            content_type != "application/octet-stream",
        ),
        file,
    })
}

pub(super) async fn seek_and_take(
    mut file: File,
    range: ByteRange,
) -> Result<Take<File>, AppError> {
    file.seek(SeekFrom::Start(range.start))
        .await
        .map_err(|err| AppError::Internal(format!("failed to seek: {err}")))?;

    Ok(file.take(range.len()))
}

fn content_type(path: &Path) -> &'static str {
    let extension = path
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.to_ascii_lowercase());

    match extension.as_deref() {
        Some("html" | "htm") => "text/html; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        Some("js" | "mjs") => "text/javascript; charset=utf-8",
        Some("json") => "application/json",
        Some("xml") => "application/xml",
        Some("txt" | "log" | "md" | "csv" | "yaml" | "yml" | "toml" | "ini" | "rs" | "py") => {
            "text/plain; charset=utf-8"
        }
        Some("png") => "image/png",
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("webp") => "image/webp",
        Some("svg") => "image/svg+xml",
        Some("ico") => "image/x-icon",
        Some("pdf") => "application/pdf",
        Some("mp3") => "audio/mpeg",
        Some("wav") => "audio/wav",
        Some("ogg") => "audio/ogg",
        Some("m4a") => "audio/mp4",
        Some("mp4") => "video/mp4",
        Some("webm") => "video/webm",
        Some("mkv") => "video/x-matroska",
        Some("zip") => "application/zip",
        Some("gz") => "application/gzip",
        Some("tar") => "application/x-tar",
        Some("7z") => "application/x-7z-compressed",
        Some("apk") => "application/vnd.android.package-archive",
        _ => "application/octet-stream",
    }
}

fn content_disposition(name: &str, inline: bool) -> String {
    let disposition = if inline { "inline" } else { "attachment" };
    let mut encoded = String::with_capacity(name.len());

    for byte in name.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'-' | b'_' | b'~') {
            encoded.push(byte as char);
        } else {
            encoded.push_str(&format!("%{byte:02X}"));
        }
    }

    format!("{disposition}; filename*=UTF-8''{encoded}")
}
