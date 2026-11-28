use std::{
    path::{Path, PathBuf},
    process::Stdio,
    time::{SystemTime, UNIX_EPOCH},
};

use axum::{
    extract::{rejection::JsonRejection, Path as AxumPath, State},
    http::StatusCode,
    routing::{delete, get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use tokio::{fs, process::Command};

use crate::{
    core::{
        error::AppError,
        services::{ServiceRecord, ServiceStatus},
    },
    state::AppState,
};

#[derive(Serialize)]
struct ServicesResponse {
    services: Vec<ServiceRecord>,
}

async fn list_services(State(state): State<AppState>) -> Json<ServicesResponse> {
    let mut services: Vec<ServiceRecord> = state
        .services()
        .lock()
        .await
        .values()
        .cloned()
        .collect();

    services.sort_by(|a, b| a.name.cmp(&b.name));

    Json(ServicesResponse { services })
}

#[derive(Deserialize)]
struct StartRequest {
    name: String,
    command: String,
    cwd: Option<String>,
}

async fn start_service(
    State(state): State<AppState>,
    payload: Result<Json<StartRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<ServiceRecord>), AppError> {
    let Json(request) =
        payload.map_err(|rejection| AppError::BadRequest(rejection.body_text()))?;

    let name = request.name.trim();
    if !valid_name(name) {
        return Err(AppError::BadRequest(
            "invalid `name`: use 1-64 letters, digits, '.', '_' or '-'".to_string(),
        ));
    }

    let command_line = request.command.trim();
    if command_line.is_empty() {
        return Err(AppError::BadRequest(
            "`command` must not be empty".to_string(),
        ));
    }

    let cwd = resolve_cwd(&state, request.cwd.as_deref()).await?;
    let mut services = state.services().lock().await;

    if let Some(existing) = services.get(name) {
        if matches!(existing.status, ServiceStatus::Running) {
            return Err(AppError::Conflict(format!(
                "service already running: {name}"
            )));
        }
    }

    let mut command = Command::new("sh");
    command
        .arg("-c")
        .arg(command_line)
        .current_dir(&cwd)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    let mut child = command
        .spawn()
        .map_err(|err| AppError::Internal(format!("failed to start `{name}`: {err}")))?;

    let pid = child
        .id()
        .ok_or_else(|| AppError::Internal(format!("service `{name}` has no pid")))?;

    let record = ServiceRecord {
        name: name.to_string(),
        command: command_line.to_string(),
        cwd: cwd.to_string_lossy().into_owned(),
        pid: Some(pid),
        started_at: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_secs())
            .unwrap_or(0),
        status: ServiceStatus::Running,
    };

    services.insert(name.to_string(), record.clone());
    drop(services);

    let services = state.services().clone();
    let tracked_name = name.to_string();
    tokio::spawn(async move {
        let status = match child.wait().await {
            Ok(status) => ServiceStatus::Exited {
                code: status.code(),
            },
            Err(err) => ServiceStatus::Failed {
                error: err.to_string(),
            },
        };

        let mut services = services.lock().await;
        if let Some(record) = services.get_mut(&tracked_name) {
            record.pid = None;
            record.status = status;
        }
    });

    Ok((StatusCode::CREATED, Json(record)))
}

async fn stop_service(
    State(state): State<AppState>,
    AxumPath(name): AxumPath<String>,
) -> Result<Json<ServiceRecord>, AppError> {
    let mut services = state.services().lock().await;

    let record = services
        .get_mut(&name)
        .ok_or_else(|| AppError::NotFound(format!("service not found: {name}")))?;

    let pid = match record.status {
        ServiceStatus::Running => record.pid,
        _ => None,
    };

    let Some(pid) = pid else {
        return Err(AppError::Conflict(format!(
            "service is not running: {name}"
        )));
    };

    let result = unsafe { libc::kill(pid as libc::pid_t, libc::SIGTERM) };

    if result != 0 {
        let err = std::io::Error::last_os_error();

        if err.raw_os_error() == Some(libc::ESRCH) {
            record.pid = None;
            record.status = ServiceStatus::Exited { code: None };
            return Ok(Json(record.clone()));
        }

        return Err(AppError::Internal(format!(
            "failed to stop `{name}`: {err}"
        )));
    }

    Ok(Json(record.clone()))
}

#[derive(Serialize)]
struct DeleteResponse {
    name: String,
}

async fn delete_service(
    State(state): State<AppState>,
    AxumPath(name): AxumPath<String>,
) -> Result<Json<DeleteResponse>, AppError> {
    let mut services = state.services().lock().await;

    match services.get(&name) {
        None => return Err(AppError::NotFound(format!("service not found: {name}"))),
        Some(record) if matches!(record.status, ServiceStatus::Running) => {
            return Err(AppError::Conflict(format!(
                "stop the service first: {name}"
            )));
        }
        _ => {}
    }

    services.remove(&name);

    Ok(Json(DeleteResponse { name }))
}

async fn resolve_cwd(state: &AppState, cwd: Option<&str>) -> Result<PathBuf, AppError> {
    let root = state.root();

    let Some(cwd) = cwd.filter(|cwd| !cwd.is_empty()) else {
        return Ok(root.to_path_buf());
    };

    let requested = Path::new(cwd);
    let requested = if requested.is_absolute() {
        requested.to_path_buf()
    } else {
        root.join(requested)
    };

    let cwd = fs::canonicalize(&requested).await.map_err(|err| match err.kind() {
        std::io::ErrorKind::NotFound => {
            AppError::NotFound(format!("cwd not found: {}", requested.display()))
        }
        std::io::ErrorKind::PermissionDenied => {
            AppError::Forbidden(format!("permission denied: {}", requested.display()))
        }
        _ => AppError::Internal(format!("{}: {err}", requested.display())),
    })?;

    if !cwd.starts_with(root) {
        return Err(AppError::Forbidden(format!(
            "cwd outside the allowed root: {}",
            requested.display()
        )));
    }

    let metadata = fs::metadata(&cwd)
        .await
        .map_err(|err| AppError::Internal(format!("{}: {err}", cwd.display())))?;

    if !metadata.is_dir() {
        return Err(AppError::BadRequest(format!(
            "cwd is not a directory: {}",
            cwd.display()
        )));
    }

    Ok(cwd)
}

fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 64
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list_services).post(start_service))
        .route("/{name}/stop", post(stop_service))
        .route("/{name}", delete(delete_service))
}

#[cfg(test)]
mod tests {
    use super::valid_name;

    #[test]
    fn validates_service_names() {
        assert!(valid_name("web"));
        assert!(valid_name("my-service_1.2"));
        assert!(!valid_name(""));
        assert!(!valid_name("bad/name"));
        assert!(!valid_name("with space"));
        assert!(!valid_name(&"x".repeat(65)));
    }
}
