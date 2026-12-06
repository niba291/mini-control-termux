use std::convert::Infallible;

use axum::{
    extract::{rejection::JsonRejection, Path as AxumPath, Query, State},
    http::StatusCode,
    response::sse::{Event, Sse},
    routing::{delete, get, post},
    Json, Router,
};
use futures_util::Stream;

use crate::{
    core::{error::AppError, services::ServiceRecord},
    state::AppState,
};

use super::{
    dto::{
        ClearLogsResponse, DeleteResponse, LogsQuery, LogsResponse, ServicesResponse, StartRequest,
    },
    lifecycle, logs, stream,
};

fn parse_lines(value: Option<&str>, default: usize) -> Result<usize, AppError> {
    match value {
        None => Ok(default),
        Some(value) => value
            .parse::<usize>()
            .map_err(|_| AppError::BadRequest(format!("invalid `lines` value: {value}"))),
    }
}

async fn list_services(State(state): State<AppState>) -> Json<ServicesResponse> {
    Json(ServicesResponse {
        services: lifecycle::list(state.services()).await,
    })
}

async fn start_service(
    State(state): State<AppState>,
    payload: Result<Json<StartRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<ServiceRecord>), AppError> {
    let Json(request) =
        payload.map_err(|rejection| AppError::BadRequest(rejection.body_text()))?;

    let record = lifecycle::start(
        state.services(),
        state.config(),
        &request.name,
        &request.command,
        request.cwd.as_deref(),
    )
    .await?;

    Ok((StatusCode::CREATED, Json(record)))
}

async fn stop_service(
    State(state): State<AppState>,
    AxumPath(name): AxumPath<String>,
) -> Result<Json<ServiceRecord>, AppError> {
    Ok(Json(lifecycle::stop(state.services(), &name).await?))
}

async fn delete_service(
    State(state): State<AppState>,
    AxumPath(name): AxumPath<String>,
) -> Result<Json<DeleteResponse>, AppError> {
    lifecycle::delete(state.services(), &name).await?;

    Ok(Json(DeleteResponse { name }))
}

async fn service_logs(
    State(state): State<AppState>,
    AxumPath(name): AxumPath<String>,
    Query(query): Query<LogsQuery>,
) -> Result<Json<LogsResponse>, AppError> {
    let requested = parse_lines(query.lines.as_deref(), 200)?;

    if requested == 0 {
        return Err(AppError::BadRequest(
            "`lines` must be greater than 0".to_string(),
        ));
    }

    let outcome = logs::tail(state.services(), &name, requested).await?;

    Ok(Json(LogsResponse {
        name,
        total: outcome.total,
        returned: outcome.lines.len(),
        lines: outcome.lines,
    }))
}

async fn clear_logs(
    State(state): State<AppState>,
    AxumPath(name): AxumPath<String>,
) -> Result<Json<ClearLogsResponse>, AppError> {
    logs::clear(state.services(), &name).await?;

    Ok(Json(ClearLogsResponse {
        name,
        cleared: true,
    }))
}

async fn stream_logs(
    State(state): State<AppState>,
    AxumPath(name): AxumPath<String>,
    Query(query): Query<LogsQuery>,
) -> Result<Sse<impl Stream<Item = Result<Event, Infallible>> + use<>>, AppError> {
    let requested = parse_lines(query.lines.as_deref(), 50)?;

    stream::open(state.services(), &name, requested).await
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list_services).post(start_service))
        .route("/{name}/stop", post(stop_service))
        .route("/{name}/logs", get(service_logs).delete(clear_logs))
        .route("/{name}/logs/stream", get(stream_logs))
        .route("/{name}", delete(delete_service))
}
