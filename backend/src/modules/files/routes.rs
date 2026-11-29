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
use tokio_util::io::ReaderStream;

use crate::{core::error::AppError, state::AppState};

use super::{delete, download, list, mkdir, rename, upload};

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

impl From<list::DirEntry> for FileEntry {
    fn from(entry: list::DirEntry) -> Self {
        Self {
            name: entry.name,
            path: entry.path,
            is_dir: entry.is_dir,
            size: entry.size,
            modified: entry.modified,
        }
    }
}

fn require_query<'a>(value: Option<&'a str>, name: &str) -> Result<&'a str, AppError> {
    value
        .filter(|value| !value.is_empty())
        .ok_or_else(|| AppError::BadRequest(format!("missing `{name}` query parameter")))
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
    let outcome = list::list(state.root(), query.path.as_deref()).await?;

    Ok(Json(ListResponse {
        path: outcome.path,
        entries: outcome.entries.into_iter().map(FileEntry::from).collect(),
    }))
}

async fn download_file(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
) -> Result<Response, AppError> {
    let path = require_query(query.path.as_deref(), "path")?;

    let outcome = download::open(state.root(), path).await?;

    let mut response = Response::new(Body::from_stream(ReaderStream::new(outcome.file)));
    let headers = response.headers_mut();

    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static(outcome.content_type),
    );
    if let Ok(value) = HeaderValue::from_str(&outcome.size.to_string()) {
        headers.insert(header::CONTENT_LENGTH, value);
    }
    if let Ok(value) = HeaderValue::from_str(&outcome.content_disposition) {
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
    let path = require_query(query.path.as_deref(), "path")?;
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

async fn make_dir(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
) -> Result<(StatusCode, Json<MkdirResponse>), AppError> {
    let path = require_query(query.path.as_deref(), "path")?;

    let outcome = mkdir::mkdir(state.root(), path).await?;

    Ok((
        StatusCode::CREATED,
        Json(MkdirResponse {
            path: outcome.path,
        }),
    ))
}

#[derive(Serialize)]
struct RenameResponse {
    from: String,
    to: String,
}

async fn rename_entry(
    State(state): State<AppState>,
    Query(query): Query<RenameQuery>,
) -> Result<Json<RenameResponse>, AppError> {
    let from = require_query(query.from.as_deref(), "from")?;
    let to = require_query(query.to.as_deref(), "to")?;

    let outcome = rename::rename(state.root(), from, to).await?;

    Ok(Json(RenameResponse {
        from: outcome.from,
        to: outcome.to,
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
    let path = require_query(query.path.as_deref(), "path")?;
    let recursive = parse_bool(query.recursive.as_deref(), "recursive")?;

    let outcome = delete::delete(state.root(), path, recursive).await?;

    Ok(Json(DeleteResponse {
        path: outcome.path,
        recursive: outcome.recursive,
    }))
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list_dir).delete(delete_entry))
        .route("/content", get(download_file).put(upload_file))
        .route("/mkdir", post(make_dir))
        .route("/rename", post(rename_entry))
}
