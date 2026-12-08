use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct DockerCreateRequest {
    #[serde(default)]
    pub compose_file: Option<String>,
    #[serde(default)]
    pub service: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ContainerInfo {
    pub id: String,
    pub names: Vec<String>,
    pub image: String,
    pub status: String,
}

#[derive(Debug, Serialize)]
pub struct ContainersResponse {
    pub containers: Vec<ContainerInfo>,
}

#[derive(Debug, Serialize)]
pub struct ContainerLogsResponse {
    pub container: String,
    pub logs: String,
}

#[derive(Debug, Serialize)]
pub struct DockerCreateResponse {
    pub status: String,
    pub compose_file: String,
    pub service: Option<String>,
}
