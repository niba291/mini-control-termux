use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
    Router,
    routing::{delete, get},
};

use crate::{
    core::error::AppError,
    state::AppState,
};

use super::dto::{CronCreateRequest, CronDeleteResponse, CronListResponse, CronTask};

fn valid_name(name: &str) -> bool {
    let chars = name.chars();
    let mut length = 0;

    for character in chars {
        length += 1;
        if !(character.is_ascii_alphanumeric() || character == '.' || character == '_' || character == '-') {
            return false;
        }
    }

    (1..=64).contains(&length)
}

async fn list_cron_tasks(
    State(state): State<AppState>,
) -> Result<Json<CronListResponse>, AppError> {
    let mut tasks = {
        let registry = state.cron().lock().await;
        registry.values().cloned().collect::<Vec<CronTask>>()
    };
    tasks.sort_by(|a, b| a.name.cmp(&b.name));

    Ok(Json(CronListResponse { tasks }))
}

async fn create_cron_task(
    State(state): State<AppState>,
    Json(request): Json<CronCreateRequest>,
) -> Result<(StatusCode, Json<CronTask>), AppError> {
    let name = request.name.trim().to_string();
    if !valid_name(&name) {
        return Err(AppError::BadRequest(
            "invalid `name`: use 1-64 letters, digits, '.', '_' or '-'".to_string(),
        ));
    }

    let schedule = request.schedule.trim().to_string();
    if schedule.is_empty() {
        return Err(AppError::BadRequest(
            "`schedule` must not be empty".to_string(),
        ));
    }

    let command = request.command.trim().to_string();
    if command.is_empty() {
        return Err(AppError::BadRequest(
            "`command` must not be empty".to_string(),
        ));
    }

    let task = CronTask {
        name: name.clone(),
        schedule: schedule.clone(),
        command: command.clone(),
    };

    state
        .cron()
        .lock()
        .await
        .insert(name.clone(), task.clone());

    Ok((StatusCode::CREATED, Json(task)))
}

async fn delete_cron_task(
    State(state): State<AppState>,
    Path(name): Path<String>,
) -> Result<Json<CronDeleteResponse>, AppError> {
    let name = name.trim().to_string();
    let mut registry = state.cron().lock().await;

    if !registry.contains_key(&name) {
        return Err(AppError::NotFound(format!("task not found: {name}")));
    }

    registry.remove(&name);

    Ok(Json(CronDeleteResponse { name }))
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list_cron_tasks).post(create_cron_task))
        .route("/{name}", delete(delete_cron_task))
}
