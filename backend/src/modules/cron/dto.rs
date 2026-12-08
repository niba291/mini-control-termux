use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
pub struct CronTask {
    pub name: String,
    pub schedule: String,
    pub command: String,
}

#[derive(Debug, Deserialize)]
pub struct CronCreateRequest {
    pub name: String,
    pub schedule: String,
    pub command: String,
}

#[derive(Debug, Serialize)]
pub struct CronListResponse {
    pub tasks: Vec<CronTask>,
}

#[derive(Debug, Serialize)]
pub struct CronDeleteResponse {
    pub name: String,
}
