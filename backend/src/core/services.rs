use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct ServiceRecord {
    pub name: String,
    pub command: String,
    pub cwd: String,
    pub pid: Option<u32>,
    pub started_at: u64,
    pub status: ServiceStatus,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum ServiceStatus {
    Running,
    Exited { code: Option<i32> },
    Failed { error: String },
}
