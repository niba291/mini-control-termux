use std::{path::Path, time::UNIX_EPOCH};

use axum::{
    body::Body,
    extract::{Query, State},
    http::{header, HeaderValue, StatusCode},
    response::Response,
    routing::{get, post},
    Json, Router,
};
use futures_util::TryStreamExt;
use serde::{Deserialize, Serialize};
use tokio::fs::{self, File};
use tokio_util::io::ReaderStream;

use crate::{core::error::AppError, state::AppState};

use super::{
    path::{entry_exists, io_error, resolve, resolve_parent},
    upload,
};

#[derive(Deserialize)]
struct PathQuery {
    path: Option<String>,
}

#[derive(Deserialize)]
struct RenameQuery {
    from: Option<String>,
    to: Option<String>,
}

#[derive(Deserialize)]
struct DeleteQuery {
    path: Option<String>,
    recursive: Option<String>,
}

#[derive(Deserialize)]
struct UploadQuery {
    path: Option<String>,
    overwrite: Option<String>,
}

#[derive(Serialize)]
struct FileEntry {
    name: String,
    path: String,
    is_dir: bool,
    size: u64,
    modified: Option<u64>,
}

#[derive(Serialize)]
struct ListResponse {
    path: String,
    entries: Vec<FileEntry>,
}

fn resolve_request_path(path: Option<&str>) -> Result<&str, AppError> {
    path.filter(|path| !path.is_empty())
        .ok_or_else(|| AppError::BadRequest("missing `path` query parameter".to_string()))
}

fn parse_bool(value: Option<&str>, name: &str) -> Result<bool, AppError> {
    match value {
        None | Some("false") => Ok(false),
        Some("true") => Ok(true),
        Some(other) => Err(AppError::BadRequest(format!(
            "invalid `{name}` value: {other} (expected true or false)"
        ))),
    }
}

async fn list_dir(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
) -> Result<Json<ListResponse>, AppError> {
    let root = state.root();
    let requested = match query.path.as_deref() {
        Some(path) if !path.is_empty() => resolve(root, path),
        _ => root.to_path_buf(),
    };

    let dir = fs::canonicalize(&requested)
        .await
        .map_err(|err| io_error(err, &requested))?;

    if !dir.starts_with(root) {
        return Err(AppError::Forbidden(format!(
            "path outside the allowed root: {}",
            requested.display()
        )));
    }

    let metadata = fs::metadata(&dir)
        .await
        .map_err(|err| io_error(err, &dir))?;

    if !metadata.is_dir() {
        return Err(AppError::BadRequest(format!(
            "not a directory: {}",
            dir.display()
        )));
    }

    let mut read_dir = fs::read_dir(&dir).await.map_err(|err| io_error(err, &dir))?;
    let mut entries = Vec::new();

    while let Some(entry) = read_dir
        .next_entry()
        .await
        .map_err(|err| io_error(err, &dir))?
    {
        let path = entry.path();
        let file_type = entry.file_type().await.map_err(|err| io_error(err, &path))?;
        let metadata = entry.metadata().await.ok();

        entries.push(FileEntry {
            name: entry.file_name().to_string_lossy().into_owned(),
            path: path.to_string_lossy().into_owned(),
            is_dir: file_type.is_dir(),
            size: if file_type.is_dir() {
                0
            } else {
                metadata.as_ref().map_or(0, |m| m.len())
            },
            modified: metadata
                .as_ref()
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs()),
        });
    }

    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    Ok(Json(ListResponse {
        path: dir.to_string_lossy().into_owned(),
        entries,
    }))
}

async fn download(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
) -> Result<Response, AppError> {
    let root = state.root();
    let path = query
        .path
        .as_deref()
        .filter(|path| !path.is_empty())
        .ok_or_else(|| AppError::BadRequest("missing `path` query parameter".to_string()))?;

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

    let mut response = Response::new(Body::from_stream(ReaderStream::new(file)));
    let headers = response.headers_mut();

    headers.insert(header::CONTENT_TYPE, HeaderValue::from_static(content_type));
    if let Ok(value) = HeaderValue::from_str(&metadata.len().to_string()) {
        headers.insert(header::CONTENT_LENGTH, value);
    }
    if let Ok(value) = HeaderValue::from_str(&content_disposition(
        &name,
        content_type != "application/octet-stream",
    )) {
        headers.insert(header::CONTENT_DISPOSITION, value);
    }

    Ok(response)
}

#[derive(Serialize)]
struct UploadResponse {
    path: String,
    size: u64,
    overwritten: bool,
}

async fn upload_file(
    State(state): State<AppState>,
    Query(query): Query<UploadQuery>,
    body: Body,
) -> Result<(StatusCode, Json<UploadResponse>), AppError> {
    let path = resolve_request_path(query.path.as_deref())?;
    let overwrite = parse_bool(query.overwrite.as_deref(), "overwrite")?;

    let outcome = upload::upload(
        state.root(),
        path,
        overwrite,
        body.into_data_stream().map_err(std::io::Error::other),
    )
    .await?;

    Ok((
        if outcome.overwritten {
            StatusCode::OK
        } else {
            StatusCode::CREATED
        },
        Json(UploadResponse {
            path: outcome.path,
            size: outcome.size,
            overwritten: outcome.overwritten,
        }),
    ))
}

#[derive(Serialize)]
struct MkdirResponse {
    path: String,
}

async fn mkdir(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
) -> Result<(StatusCode, Json<MkdirResponse>), AppError> {
    let root = state.root();
    let path = query
        .path
        .as_deref()
        .filter(|path| !path.is_empty())
        .ok_or_else(|| AppError::BadRequest("missing `path` query parameter".to_string()))?;

    let (parent, name) = resolve_parent(root, path).await?;
    let destination = parent.join(&name);

    if entry_exists(&destination).await? {
        return Err(AppError::Conflict(format!(
            "path already exists: {}",
            destination.display()
        )));
    }

    fs::create_dir(&destination)
        .await
        .map_err(|err| io_error(err, &destination))?;

    Ok((
        StatusCode::CREATED,
        Json(MkdirResponse {
            path: destination.to_string_lossy().into_owned(),
        }),
    ))
}

#[derive(Serialize)]
struct RenameResponse {
    from: String,
    to: String,
}

async fn rename(
    State(state): State<AppState>,
    Query(query): Query<RenameQuery>,
) -> Result<Json<RenameResponse>, AppError> {
    let root = state.root();
    let from = query
        .from
        .as_deref()
        .filter(|path| !path.is_empty())
        .ok_or_else(|| AppError::BadRequest("missing `from` query parameter".to_string()))?;
    let to = query
        .to
        .as_deref()
        .filter(|path| !path.is_empty())
        .ok_or_else(|| AppError::BadRequest("missing `to` query parameter".to_string()))?;

    let (source_parent, source_name) = resolve_parent(root, from).await?;
    let (dest_parent, dest_name) = resolve_parent(root, to).await?;

    let source = source_parent.join(&source_name);
    let destination = dest_parent.join(&dest_name);

    fs::symlink_metadata(&source)
        .await
        .map_err(|err| io_error(err, &source))?;

    if entry_exists(&destination).await? {
        return Err(AppError::Conflict(format!(
            "path already exists: {}",
            destination.display()
        )));
    }

    fs::rename(&source, &destination)
        .await
        .map_err(|err| io_error(err, &source))?;

    Ok(Json(RenameResponse {
        from: source.to_string_lossy().into_owned(),
        to: destination.to_string_lossy().into_owned(),
    }))
}

#[derive(Serialize)]
struct DeleteResponse {
    path: String,
    recursive: bool,
}

async fn delete_entry(
    State(state): State<AppState>,
    Query(query): Query<DeleteQuery>,
) -> Result<Json<DeleteResponse>, AppError> {
    let root = state.root();
    let path = query
        .path
        .as_deref()
        .filter(|path| !path.is_empty())
        .ok_or_else(|| AppError::BadRequest("missing `path` query parameter".to_string()))?;

    let recursive = match query.recursive.as_deref() {
        None | Some("false") => false,
        Some("true") => true,
        Some(other) => {
            return Err(AppError::BadRequest(format!(
                "invalid `recursive` value: {other} (expected true or false)"
            )))
        }
    };

    let (parent, name) = resolve_parent(root, path).await?;
    let target = parent.join(&name);

    let metadata = fs::symlink_metadata(&target)
        .await
        .map_err(|err| io_error(err, &target))?;

    if metadata.is_dir() {
        if recursive {
            fs::remove_dir_all(&target)
                .await
                .map_err(|err| io_error(err, &target))?;
        } else {
            fs::remove_dir(&target)
                .await
                .map_err(|err| io_error(err, &target))?;
        }
    } else {
        fs::remove_file(&target)
            .await
            .map_err(|err| io_error(err, &target))?;
    }

    Ok(Json(DeleteResponse {
        path: target.to_string_lossy().into_owned(),
        recursive,
    }))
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

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list_dir).delete(delete_entry))
        .route("/content", get(download).put(upload_file))
        .route("/mkdir", post(mkdir))
        .route("/rename", post(rename))
}
