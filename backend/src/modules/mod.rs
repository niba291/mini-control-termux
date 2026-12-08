
use axum::{
    routing::get,
    Json,
    Router,
};

use serde::Serialize;

pub mod cron;
pub mod docker;
pub mod files;
pub mod health;
pub mod services;
pub mod system;

use crate::{
    core::modules::{registered_modules, ModuleInfo},
    state::AppState,
};

#[derive(Serialize)]
struct ModulesResponse {
    modules: Vec<ModuleInfo>,
}

async fn list_modules() -> Json<ModulesResponse> {
    Json(ModulesResponse {
        modules: registered_modules(),
    })
}

pub fn router() -> Router<AppState> {
    Router::new()
        .nest("/cron", cron::routes::router())
        .nest("/docker", docker::routes::router())
        .nest("/health", health::routes::router())
        .nest("/files", files::routes::router())
        .nest("/system", system::routes::router())
        .nest("/services", services::routes::router())
        .route("/modules", get(list_modules))
}
