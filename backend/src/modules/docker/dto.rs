use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub(super) struct DockerPsEntry {
    #[serde(rename = "ID", alias = "Id")]
    pub(super) id: String,
    #[serde(rename = "Names", default)]
    pub(super) names: String,
    #[serde(rename = "Image", default)]
    pub(super) image: String,
    #[serde(rename = "State", default)]
    pub(super) state: String,
    #[serde(rename = "Status", default)]
    pub(super) status: String,
    #[serde(rename = "Ports", default)]
    pub(super) ports: String,
    #[serde(rename = "CreatedAt", default)]
    pub(super) created_at: String,
    #[serde(rename = "RunningFor", default)]
    pub(super) running_for: String,
}

#[derive(Debug, Serialize)]
pub(super) struct ContainerInfo {
    pub(super) id: String,
    pub(super) name: String,
    pub(super) image: String,
    pub(super) state: String,
    pub(super) status: String,
    pub(super) ports: String,
    pub(super) created_at: String,
}

#[derive(Debug, Serialize)]
pub(super) struct ContainersResponse {
    pub(super) containers: Vec<ContainerInfo>,
}

#[derive(Debug, Serialize)]
pub(super) struct ContainerActionResponse {
    pub(super) container: String,
    pub(super) action: &'static str,
}

#[derive(Debug, Serialize)]
pub(super) struct ContainerLogsResponse {
    pub(super) container: String,
    pub(super) logs: String,
}

#[derive(Debug, Deserialize)]
pub(super) struct DockerCreateRequest {
    #[serde(default)]
    pub(super) compose_file: Option<String>,
    #[serde(default)]
    pub(super) service: Option<String>,
}

#[derive(Debug, Serialize)]
pub(super) struct DockerCreateResponse {
    pub(super) status: String,
    pub(super) compose_file: String,
    pub(super) service: Option<String>,
}
