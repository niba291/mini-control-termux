use serde::{Deserialize, Serialize};

use crate::core::services::{LogLine, ServiceRecord};

#[derive(Serialize)]
pub(super) struct ServicesResponse {
    pub(super) services: Vec<ServiceRecord>,
}

#[derive(Deserialize)]
pub(super) struct StartRequest {
    pub(super) name: String,
    pub(super) command: String,
    pub(super) cwd: Option<String>,
}

#[derive(Serialize)]
pub(super) struct DeleteResponse {
    pub(super) name: String,
}

#[derive(Deserialize)]
pub(super) struct LogsQuery {
    pub(super) lines: Option<String>,
}

#[derive(Serialize)]
pub(super) struct LogsResponse {
    pub(super) name: String,
    pub(super) total: usize,
    pub(super) returned: usize,
    pub(super) lines: Vec<LogLine>,
}

#[derive(Serialize)]
pub(super) struct ClearLogsResponse {
    pub(super) name: String,
    pub(super) cleared: bool,
}
