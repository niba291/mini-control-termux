use std::{io::ErrorKind, time::Duration};

use tokio::{process::Command, time::timeout};

use crate::core::error::AppError;

use super::dto::{
    ContainerActionResponse, ContainerInfo, ContainersResponse, DockerPsEntry,
};

const COMMAND_TIMEOUT: Duration = Duration::from_secs(45);
const MAX_LOG_LINES: usize = 5000;

pub(super) enum ContainerAction {
    Start,
    Stop,
    Restart,
}

impl ContainerAction {
    fn command(&self) -> &'static str {
        match self {
            ContainerAction::Start => "start",
            ContainerAction::Stop => "stop",
            ContainerAction::Restart => "restart",
        }
    }

    fn label(&self) -> &'static str {
        match self {
            ContainerAction::Start => "started",
            ContainerAction::Stop => "stopped",
            ContainerAction::Restart => "restarted",
        }
    }
}

fn validate_container(container: &str) -> Result<(), AppError> {
    if container.is_empty() || container.starts_with('-') {
        return Err(AppError::BadRequest(
            "invalid container id".to_string(),
        ));
    }

    Ok(())
}

async fn execute(args: &[&str]) -> Result<(String, String), AppError> {
    let output = timeout(
        COMMAND_TIMEOUT,
        Command::new("docker")
            .args(args)
            .kill_on_drop(true)
            .output(),
    )
    .await
    .map_err(|_| {
        AppError::Unavailable("docker no respondió a tiempo".to_string())
    })?
    .map_err(|err| match err.kind() {
        ErrorKind::NotFound => {
            AppError::Unavailable("docker no está instalado en el servidor".to_string())
        }
        _ => AppError::Internal(format!("docker command failed: {err}")),
    })?;

    let stdout = String::from_utf8_lossy(&output.stdout).into_owned();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();

    if !output.status.success() {
        let message = if stderr.is_empty() {
            "docker no pudo completar la operación".to_string()
        } else {
            stderr
        };
        return Err(AppError::Conflict(message));
    }

    Ok((stdout, stderr))
}

async fn run(args: &[&str]) -> Result<String, AppError> {
    Ok(execute(args).await?.0)
}

fn parse_entries(stdout: &str) -> Result<Vec<DockerPsEntry>, AppError> {
    let trimmed = stdout.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }

    if trimmed.starts_with('[') {
        return serde_json::from_str(trimmed).map_err(|err| {
            AppError::Internal(format!("docker ps output invalid: {err}"))
        });
    }

    trimmed
        .lines()
        .filter(|line| !line.trim().is_empty())
        .map(|line| {
            serde_json::from_str::<DockerPsEntry>(line).map_err(|err| {
                AppError::Internal(format!("docker ps output invalid: {err}"))
            })
        })
        .collect()
}

fn default_name(entry: &DockerPsEntry) -> String {
    let short_id = entry.id.chars().take(12).collect::<String>();

    entry
        .names
        .split(',')
        .map(|name| name.trim().trim_start_matches('/'))
        .find(|name| !name.is_empty())
        .map(str::to_string)
        .unwrap_or(short_id)
}

pub(super) async fn list() -> Result<ContainersResponse, AppError> {
    let stdout = run(&["ps", "-a", "--format", "json"]).await?;

    let containers = parse_entries(&stdout)?
        .into_iter()
        .map(|entry| ContainerInfo {
            name: default_name(&entry),
            id: entry.id,
            image: entry.image,
            state: entry.state,
            status: entry.status,
            ports: entry.ports,
            created_at: if entry.created_at.is_empty() {
                entry.running_for
            } else {
                entry.created_at
            },
        })
        .collect();

    Ok(ContainersResponse { containers })
}

pub(super) async fn action(
    container: &str,
    action: ContainerAction,
) -> Result<ContainerActionResponse, AppError> {
    validate_container(container)?;
    run(&[action.command(), container]).await?;

    Ok(ContainerActionResponse {
        container: container.to_string(),
        action: action.label(),
    })
}

pub(super) async fn remove(
    container: &str,
    force: bool,
) -> Result<ContainerActionResponse, AppError> {
    validate_container(container)?;

    let mut args = vec!["rm"];
    if force {
        args.push("--force");
    }
    args.push(container);

    run(&args).await?;

    Ok(ContainerActionResponse {
        container: container.to_string(),
        action: "removed",
    })
}

pub(super) async fn logs(container: &str, tail: usize) -> Result<String, AppError> {
    validate_container(container)?;

    let tail = tail.clamp(1, MAX_LOG_LINES).to_string();
    let (stdout, stderr) = execute(&["logs", "--tail", &tail, container]).await?;

    Ok(match (stdout.is_empty(), stderr.is_empty()) {
        (false, false) => format!("{stdout}\n{stderr}"),
        (false, true) => stdout,
        (true, false) => stderr,
        (true, true) => String::new(),
    })
}
