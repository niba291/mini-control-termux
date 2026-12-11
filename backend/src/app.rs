use axum::{
    http::{Method, Uri},
    routing::get,
    Json, Router,
};
use serde::Serialize;
use tower_http::{cors::CorsLayer, trace::TraceLayer};

use crate::{
    core::error::AppError,
    modules,
    state::AppState,
};

#[derive(Serialize)]
struct ServerInfo {
    name: &'static str,
    version: &'static str,
    endpoints: Vec<&'static str>,
}

async fn root() -> Json<ServerInfo> {
    Json(ServerInfo {
        name: "Pocket Server",
        version: env!("CARGO_PKG_VERSION"),
        endpoints: vec![
            "/",
            "/api/health",
            "/api/modules",
            "/api/files",
            "/api/files/content?path=...",
            "PUT /api/files/content?path=...[&overwrite=true]",
            "POST /api/files/mkdir?path=...",
            "POST /api/files/rename?from=...&to=...",
            "DELETE /api/files?path=...[&recursive=true]",
            "GET /api/files/thumbnail/video?path=...",
            "GET /api/files/thumbnail/image?path=...",
            "GET /api/files/thumbnail/pdf?path=...",
            "/api/system/processes",
            "POST /api/system/processes/{pid}/stop",
            "POST /api/system/processes/{pid}/kill",
            "/api/system/info",
            "/api/services",
            "POST /api/services",
            "POST /api/services/{name}/stop",
            "GET /api/services/{name}/logs?lines=200",
            "GET /api/services/{name}/logs/stream (SSE)",
            "DELETE /api/services/{name}/logs",
            "DELETE /api/services/{name}",
            "GET /api/docker/containers",
            "POST /api/docker/containers/{id}/start",
            "POST /api/docker/containers/{id}/stop",
            "POST /api/docker/containers/{id}/restart",
            "DELETE /api/docker/containers/{id}[?force=true]",
            "GET /api/docker/containers/{id}/logs?tail=200",
            "POST /api/docker/compose/up",
            "GET /api/cron",
            "POST /api/cron",
            "DELETE /api/cron/{name}",
        ],
    })
}

async fn not_found(uri: Uri) -> AppError {
    AppError::NotFound(format!("route not found: {uri}"))
}

async fn method_not_allowed(method: Method, uri: Uri) -> AppError {
    AppError::MethodNotAllowed(format!("method {method} not allowed for {uri}"))
}

pub fn create_app(state: AppState) -> Router {
    modules::files::spawn_background_tasks(state.clone());

    let cors = CorsLayer::permissive();

    Router::new()
        .route("/", get(root))
        .nest("/api", modules::router())
        .fallback(not_found)
        .method_not_allowed_fallback(method_not_allowed)
        .layer(TraceLayer::new_for_http())
        .layer(cors)
        .with_state(state)
}