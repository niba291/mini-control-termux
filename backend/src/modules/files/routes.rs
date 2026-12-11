use std::path::Path;

use axum::{
    Json, Router,
    body::Body,
    extract::{Query, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::Response,
    routing::{get, post},
};
use futures_util::TryStreamExt;
use tokio_util::io::ReaderStream;

use crate::{core::error::AppError, state::AppState};

use super::{
    delete, download,
    dto::{
        DeleteQuery, DeleteResponse, FileEntry, ListQuery, ListResponse, MkdirResponse, PathQuery,
        RenameQuery, RenameResponse, UploadQuery, UploadResponse,
    },
    list::{self, Pagination, Sort},
    mkdir,
    range::{self, RangeSelection},
    rename, thumbnail, upload,
};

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

fn visible_path(state: &AppState, path: &str) -> Result<String, AppError> {
    state
        .resolve_visible_path(path)
        .map(|path| path.to_string_lossy().into_owned())
}

async fn list_dir(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
    Query(list_query): Query<ListQuery>,
) -> Result<Json<ListResponse>, AppError> {
    let requested = query
        .path
        .as_deref()
        .map(|path| visible_path(&state, path))
        .transpose()?;
    let pagination = Pagination::new(list_query.page, list_query.page_size);
    let sort = Sort::new(list_query.sort.as_deref(), list_query.order.as_deref())?;
    let outcome = list::list(state.root(), requested.as_deref(), pagination, sort).await?;

    Ok(Json(ListResponse {
        path: state
            .visible_path(Path::new(&outcome.path))
            .to_string_lossy()
            .into_owned(),
        entries: outcome
            .entries
            .into_iter()
            .map(|entry| {
                let mut entry = FileEntry::from(entry);
                entry.path = state
                    .visible_path(Path::new(&entry.path))
                    .to_string_lossy()
                    .into_owned();
                entry
            })
            .collect(),
        total: outcome.total,
        page: outcome.page,
        page_size: outcome.page_size,
        has_more: outcome.has_more,
    }))
}

async fn download_file(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let path = require_query(query.path.as_deref(), "path")?;

    let path = visible_path(&state, path)?;
    let outcome = download::open(state.root(), &path).await?;

    let range_header = headers
        .get(header::RANGE)
        .and_then(|value| value.to_str().ok());

    let download::DownloadOutcome {
        size,
        content_type,
        content_disposition,
        file,
    } = outcome;

    let (mut response, length) = match range::parse(range_header, size) {
        RangeSelection::Full => (
            Response::new(Body::from_stream(ReaderStream::new(file))),
            Some(size),
        ),
        RangeSelection::Partial(byte_range) => {
            let body = download::seek_and_take(file, byte_range).await?;
            let mut response = Response::new(Body::from_stream(ReaderStream::new(body)));
            *response.status_mut() = StatusCode::PARTIAL_CONTENT;

            if let Ok(value) = HeaderValue::from_str(&format!(
                "bytes {}-{}/{}",
                byte_range.start, byte_range.end, size
            )) {
                response
                    .headers_mut()
                    .insert(header::CONTENT_RANGE, value);
            }

            (response, Some(byte_range.len()))
        }
        RangeSelection::Unsatisfiable => {
            let mut response = Response::new(Body::empty());
            *response.status_mut() = StatusCode::RANGE_NOT_SATISFIABLE;

            if let Ok(value) = HeaderValue::from_str(&format!("bytes */{size}")) {
                response
                    .headers_mut()
                    .insert(header::CONTENT_RANGE, value);
            }

            (response, None)
        }
    };

    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static(content_type),
    );
    headers.insert(header::ACCEPT_RANGES, HeaderValue::from_static("bytes"));
    if let Some(length) = length {
        if let Ok(value) = HeaderValue::from_str(&length.to_string()) {
            headers.insert(header::CONTENT_LENGTH, value);
        }
    }
    if let Ok(value) = HeaderValue::from_str(&content_disposition) {
        headers.insert(header::CONTENT_DISPOSITION, value);
    }

    Ok(response)
}

async fn upload_file(
    State(state): State<AppState>,
    Query(query): Query<UploadQuery>,
    body: Body,
) -> Result<(StatusCode, Json<UploadResponse>), AppError> {
    let path = require_query(query.path.as_deref(), "path")?;
    let overwrite = parse_bool(query.overwrite.as_deref(), "overwrite")?;
    let path = visible_path(&state, path)?;

    let outcome = upload::upload(
        state.root(),
        &path,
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
            path: state
                .visible_path(Path::new(&outcome.path))
                .to_string_lossy()
                .into_owned(),
            size: outcome.size,
            overwritten: outcome.overwritten,
        }),
    ))
}

async fn make_dir(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
) -> Result<(StatusCode, Json<MkdirResponse>), AppError> {
    let path = require_query(query.path.as_deref(), "path")?;
    let path = visible_path(&state, path)?;

    let outcome = mkdir::mkdir(state.root(), &path).await?;

    Ok((
        StatusCode::CREATED,
        Json(MkdirResponse {
            path: state
                .visible_path(Path::new(&outcome.path))
                .to_string_lossy()
                .into_owned(),
        }),
    ))
}

async fn rename_entry(
    State(state): State<AppState>,
    Query(query): Query<RenameQuery>,
) -> Result<Json<RenameResponse>, AppError> {
    let from = require_query(query.from.as_deref(), "from")?;
    let to = require_query(query.to.as_deref(), "to")?;
    let from = visible_path(&state, from)?;
    let to = visible_path(&state, to)?;

    let outcome = rename::rename(state.root(), &from, &to).await?;

    Ok(Json(RenameResponse {
        from: state
            .visible_path(Path::new(&outcome.from))
            .to_string_lossy()
            .into_owned(),
        to: state
            .visible_path(Path::new(&outcome.to))
            .to_string_lossy()
            .into_owned(),
    }))
}

async fn delete_entry(
    State(state): State<AppState>,
    Query(query): Query<DeleteQuery>,
) -> Result<Json<DeleteResponse>, AppError> {
    let path = require_query(query.path.as_deref(), "path")?;
    let recursive = parse_bool(query.recursive.as_deref(), "recursive")?;
    let path = visible_path(&state, path)?;

    let outcome = delete::delete(state.root(), &path, recursive).await?;

    Ok(Json(DeleteResponse {
        path: state
            .visible_path(Path::new(&outcome.path))
            .to_string_lossy()
            .into_owned(),
        recursive: outcome.recursive,
    }))
}

async fn serve_thumbnail(
    state: &AppState,
    kind: thumbnail::ThumbnailKind,
    query: &PathQuery,
    headers: &HeaderMap,
) -> Result<Response, AppError> {
    let path = require_query(query.path.as_deref(), "path")?;
    let real = state.resolve_visible_path(path)?;
    let item = thumbnail::generate(state, kind, &real).await?;
    let if_none_match = headers
        .get(header::IF_NONE_MATCH)
        .and_then(|value| value.to_str().ok())
        .map(|value| value.to_string());
    thumbnail::response(&item, if_none_match.as_deref())
}

async fn thumbnail_video(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    serve_thumbnail(&state, thumbnail::ThumbnailKind::Video, &query, &headers).await
}

async fn thumbnail_image(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    serve_thumbnail(&state, thumbnail::ThumbnailKind::Image, &query, &headers).await
}

async fn thumbnail_pdf(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    serve_thumbnail(&state, thumbnail::ThumbnailKind::Pdf, &query, &headers).await
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list_dir).delete(delete_entry))
        .route("/content", get(download_file).put(upload_file))
        .route("/mkdir", post(make_dir))
        .route("/rename", post(rename_entry))
        .route("/thumbnail/video", get(thumbnail_video))
        .route("/thumbnail/image", get(thumbnail_image))
        .route("/thumbnail/pdf", get(thumbnail_pdf))
}
