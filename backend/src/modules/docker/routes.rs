use axum::{
    extract::{Path, Query},
    http::StatusCode,
    Json,
    Router,
    routing::get,
};

use serde::Deserialize;

use crate::{
    core::error::AppError,
    state::AppState,
};

use super::dto::{
    ContainerInfo, ContainerLogsResponse, ContainersResponse, DockerCreateRequest,
    DockerCreateResponse,
};

#[derive(Debug, Deserialize)]
struct DockerPsEntry {
    #[serde(rename = "Id")]
    id: String,
    #[serde(rename = "Names")]
    names: Vec<String>,
    image: String,
    status: String,
}

#[derive(Debug, Deserialize)]
struct LogsQuery {
    #[serde(default = "default_tail")]
    tail: usize,
}

fn default_tail() -> usize {
    200
}

async fn list_containers() -> Result<Json<ContainersResponse>, AppError> {
    let output = tokio::process::Command::new("docker")
        .args(["ps", "--format", "json"])
        .output()
        .await
        .map_err(|err| AppError::Internal(format!("docker command failed: {err}")))?;

    if !output.status.success() {
        return Err(AppError::Internal(format!(
            "docker ps failed: {}",
            String::from_utf8_lossy(&output.stderr)
        )));
    }

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let entries: Vec<DockerPsEntry> = serde_json::from_str(&stdout)
        .map_err(|err| AppError::Internal(format!("docker ps output invalid: {err}")))?;

    let containers = entries
        .into_iter()
        .map(|entry| ContainerInfo {
            id: entry.id.clone(),
            names: entry
                .names
                .iter()
                .map(|name| name.trim_start_matches('/').to_string())
                .collect(),
            image: entry.image.clone(),
            status: entry.status.clone(),
        })
        .collect();

    Ok(Json(ContainersResponse { containers }))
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

    let output = tokio::process::Command::new("docker")
        .args(["logs", &container, "--tail", &query.tail.to_string()])
        .output()
        .await
        .map_err(|err| AppError::Internal(format!("docker command failed: {err}")))?;

    if !output.status.success() {
        return Err(AppError::Internal(format!(
            "docker logs failed: {}",
            String::from_utf8_lossy(&output.stderr)
        )));
    }

    let logs = String::from_utf8_lossy(&output.stdout).to_string();

    Ok(Json(ContainerLogsResponse {
        container,
        logs,
    }))
}

async fn create_container(
    Json(request): Json<DockerCreateRequest>,
) -> Result<(StatusCode, Json<DockerCreateResponse>), AppError> {
    let compose_file = request
        .compose_file
        .unwrap_or_else(|| "docker-compose.yml".to_string());
    let service = request.service;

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
        .map_err(|err| AppError::Internal(format!("docker command failed: {err}")))?;

    if !output.status.success() {
        return Err(AppError::Internal(format!(
            "docker compose failed: {}",
            String::from_utf8_lossy(&output.stderr)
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
        .route("/", get(list_containers).post(create_container))
        .route("/{container}/logs", get(container_logs))
}
