use axum::{
    extract::{Path, Query},
    http::StatusCode,
    routing::{delete, get, post},
    Json, Router,
};

use serde::Deserialize;

use crate::{core::error::AppError, state::AppState};

use super::{
    containers::{self, ContainerAction},
    dto::{
        ContainerActionResponse, ContainerLogsResponse, ContainersResponse, DockerCreateRequest,
        DockerCreateResponse,
    },
};

#[derive(Debug, Deserialize)]
struct LogsQuery {
    #[serde(default = "default_tail")]
    tail: usize,
}

fn default_tail() -> usize {
    200
}

#[derive(Debug, Deserialize)]
struct RemoveQuery {
    #[serde(default)]
    force: bool,
}

async fn list_containers() -> Result<Json<ContainersResponse>, AppError> {
    Ok(Json(containers::list().await?))
}

async fn start_container(
    Path(container): Path<String>,
) -> Result<Json<ContainerActionResponse>, AppError> {
    Ok(Json(
        containers::action(&container, ContainerAction::Start).await?,
    ))
}

async fn stop_container(
    Path(container): Path<String>,
) -> Result<Json<ContainerActionResponse>, AppError> {
    Ok(Json(
        containers::action(&container, ContainerAction::Stop).await?,
    ))
}

async fn restart_container(
    Path(container): Path<String>,
) -> Result<Json<ContainerActionResponse>, AppError> {
    Ok(Json(
        containers::action(&container, ContainerAction::Restart).await?,
    ))
}

async fn remove_container(
    Path(container): Path<String>,
    Query(query): Query<RemoveQuery>,
) -> Result<Json<ContainerActionResponse>, AppError> {
    Ok(Json(containers::remove(&container, query.force).await?))
}

async fn container_logs(
    Path(container): Path<String>,
    Query(query): Query<LogsQuery>,
) -> Result<Json<ContainerLogsResponse>, AppError> {
    if query.tail == 0 {
        return Err(AppError::BadRequest(
            "`tail` must be greater than 0".to_string(),
        ));
    }

    let logs = containers::logs(&container, query.tail).await?;

    Ok(Json(ContainerLogsResponse { container, logs }))
}

async fn compose_up(
    Json(request): Json<DockerCreateRequest>,
) -> Result<(StatusCode, Json<DockerCreateResponse>), AppError> {
    let compose_file = request
        .compose_file
        .unwrap_or_else(|| "docker-compose.yml".to_string());
    let service = request.service;

    if compose_file.starts_with('-') {
        return Err(AppError::BadRequest("invalid compose file".to_string()));
    }

    let mut args: Vec<String> = vec![
        "compose".to_string(),
        "-f".to_string(),
        compose_file.clone(),
        "up".to_string(),
        "-d".to_string(),
    ];
    if let Some(service) = &service {
        args.push(service.clone());
    }

    let output = tokio::process::Command::new("docker")
        .args(args)
        .output()
        .await
        .map_err(|err| match err.kind() {
            std::io::ErrorKind::NotFound => {
                AppError::Unavailable("docker no está instalado en el servidor".to_string())
            }
            _ => AppError::Internal(format!("docker command failed: {err}")),
        })?;

    if !output.status.success() {
        return Err(AppError::Conflict(format!(
            "docker compose failed: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        )));
    }

    Ok((
        StatusCode::CREATED,
        Json(DockerCreateResponse {
            status: "started".to_string(),
            compose_file,
            service,
        }),
    ))
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/containers", get(list_containers))
        .route("/containers/{container}", delete(remove_container))
        .route("/containers/{container}/start", post(start_container))
        .route("/containers/{container}/stop", post(stop_container))
        .route("/containers/{container}/restart", post(restart_container))
        .route("/containers/{container}/logs", get(container_logs))
        .route("/compose/up", post(compose_up))
}
