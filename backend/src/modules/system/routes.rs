use axum::{extract::Path, extract::State, routing::{get, post}, Json, Router};

use crate::{core::error::AppError, state::AppState};

use super::{
    dto::{ProcessActionResponse, ProcessInfo, ProcessesResponse, SystemInfo},
    info, processes,
};

async fn list_processes() -> Result<Json<ProcessesResponse>, AppError> {
    let processes = tokio::task::spawn_blocking(processes::collect)
        .await
        .map_err(|err| AppError::Internal(format!("process scan failed: {err}")))?;

    Ok(Json(ProcessesResponse {
        count: processes.len(),
        processes: processes.into_iter().map(ProcessInfo::from).collect(),
    }))
}

async fn stop_process(
    Path(pid): Path<u32>,
) -> Result<Json<ProcessActionResponse>, AppError> {
    processes::stop_process(pid, libc::SIGTERM)?;

    Ok(Json(ProcessActionResponse {
        pid,
        action: "stopped",
    }))
}

async fn kill_process(Path(pid): Path<u32>) -> Result<Json<ProcessActionResponse>, AppError> {
    processes::stop_process(pid, libc::SIGKILL)?;

    Ok(Json(ProcessActionResponse {
        pid,
        action: "killed",
    }))
}

async fn system_info(State(state): State<AppState>) -> Result<Json<SystemInfo>, AppError> {
    let root = state.root().to_path_buf();
    let snapshot = tokio::task::spawn_blocking(move || info::collect(&root))
        .await
        .map_err(|err| AppError::Internal(format!("system info failed: {err}")))?;

    Ok(Json(SystemInfo::from(snapshot)))
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/processes", get(list_processes))
        .route("/processes/{pid}/stop", post(stop_process))
        .route("/processes/{pid}/kill", post(kill_process))
        .route("/info", get(system_info))
}
