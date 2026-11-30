use std::{
    path::{Path, PathBuf},
    process::Stdio,
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};

use tokio::{fs, process::Command, sync::Mutex};

use crate::core::{
    error::AppError,
    services::{LogBuffer, LogStream, ServiceRecord, ServiceStatus},
};

use super::{ServiceMap, logs::capture};

pub(super) async fn list(services: &ServiceMap) -> Vec<ServiceRecord> {
    let mut services: Vec<ServiceRecord> = services.lock().await.values().cloned().collect();
    services.sort_by(|a, b| a.name.cmp(&b.name));
    services
}

pub(super) async fn start(
    services: &ServiceMap,
    root: &Path,
    name: &str,
    command: &str,
    cwd: Option<&str>,
) -> Result<ServiceRecord, AppError> {
    let name = name.trim();
    if !valid_name(name) {
        return Err(AppError::BadRequest(
            "invalid `name`: use 1-64 letters, digits, '.', '_' or '-'".to_string(),
        ));
    }

    let command_line = command.trim();
    if command_line.is_empty() {
        return Err(AppError::BadRequest(
            "`command` must not be empty".to_string(),
        ));
    }

    let cwd = resolve_cwd(root, cwd).await?;
    let mut registry = services.lock().await;

    if let Some(existing) = registry.get(name) {
        if matches!(existing.status, ServiceStatus::Running) {
            return Err(AppError::Conflict(format!(
                "service already running: {name}"
            )));
        }
    }

    let mut process = Command::new("sh");
    process
        .arg("-c")
        .arg(command_line)
        .current_dir(&cwd)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = process
        .spawn()
        .map_err(|err| AppError::Internal(format!("failed to start `{name}`: {err}")))?;

    let pid = child
        .id()
        .ok_or_else(|| AppError::Internal(format!("service `{name}` has no pid")))?;

    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    let record = ServiceRecord {
        name: name.to_string(),
        command: command_line.to_string(),
        cwd: cwd.to_string_lossy().into_owned(),
        pid: Some(pid),
        started_at: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_secs())
            .unwrap_or(0),
        status: ServiceStatus::Running,
        logs: Arc::new(Mutex::new(LogBuffer::default())),
    };

    registry.insert(name.to_string(), record.clone());
    drop(registry);

    let logs = record.logs.clone();
    if let Some(stdout) = stdout {
        tokio::spawn(capture(stdout, logs.clone(), LogStream::Stdout));
    }
    if let Some(stderr) = stderr {
        tokio::spawn(capture(stderr, logs, LogStream::Stderr));
    }

    let services = services.clone();
    let tracked_name = name.to_string();
    tokio::spawn(async move {
        let status = match child.wait().await {
            Ok(status) => ServiceStatus::Exited {
                code: status.code(),
            },
            Err(err) => ServiceStatus::Failed {
                error: err.to_string(),
            },
        };

        let logs = {
            let mut services = services.lock().await;
            if let Some(record) = services.get_mut(&tracked_name) {
                record.pid = None;
                record.status = status;
                Some(record.logs.clone())
            } else {
                None
            }
        };

        if let Some(logs) = logs {
            logs.lock().await.close();
        }
    });

    Ok(record)
}

pub(super) async fn stop(services: &ServiceMap, name: &str) -> Result<ServiceRecord, AppError> {
    let mut services = services.lock().await;
    let record = services
        .get_mut(name)
        .ok_or_else(|| AppError::NotFound(format!("service not found: {name}")))?;

    let pid = match record.status {
        ServiceStatus::Running => record.pid,
        _ => None,
    };

    let Some(pid) = pid else {
        return Err(AppError::Conflict(format!(
            "service is not running: {name}"
        )));
    };

    let result = unsafe { libc::kill(pid as libc::pid_t, libc::SIGTERM) };

    if result != 0 {
        let err = std::io::Error::last_os_error();

        if err.raw_os_error() == Some(libc::ESRCH) {
            record.pid = None;
            record.status = ServiceStatus::Exited { code: None };
            return Ok(record.clone());
        }

        return Err(AppError::Internal(format!(
            "failed to stop `{name}`: {err}"
        )));
    }

    Ok(record.clone())
}

pub(super) async fn delete(services: &ServiceMap, name: &str) -> Result<(), AppError> {
    let mut services = services.lock().await;

    match services.get(name) {
        None => return Err(AppError::NotFound(format!("service not found: {name}"))),
        Some(record) if matches!(record.status, ServiceStatus::Running) => {
            return Err(AppError::Conflict(format!(
                "stop the service first: {name}"
            )));
        }
        _ => {}
    }

    let removed = services.remove(name);
    drop(services);

    if let Some(record) = removed {
        record.logs.lock().await.close();
    }

    Ok(())
}

async fn resolve_cwd(root: &Path, cwd: Option<&str>) -> Result<PathBuf, AppError> {
    let Some(cwd) = cwd.filter(|cwd| !cwd.is_empty()) else {
        return Ok(root.to_path_buf());
    };

    let requested = Path::new(cwd);
    let requested = if requested.is_absolute() {
        requested.to_path_buf()
    } else {
        root.join(requested)
    };

    let cwd = fs::canonicalize(&requested).await.map_err(|err| match err.kind() {
        std::io::ErrorKind::NotFound => {
            AppError::NotFound(format!("cwd not found: {}", requested.display()))
        }
        std::io::ErrorKind::PermissionDenied => {
            AppError::Forbidden(format!("permission denied: {}", requested.display()))
        }
        _ => AppError::Internal(format!("{}: {err}", requested.display())),
    })?;

    if !cwd.starts_with(root) {
        return Err(AppError::Forbidden(format!(
            "cwd outside the allowed root: {}",
            requested.display()
        )));
    }

    let metadata = fs::metadata(&cwd)
        .await
        .map_err(|err| AppError::Internal(format!("{}: {err}", cwd.display())))?;

    if !metadata.is_dir() {
        return Err(AppError::BadRequest(format!(
            "cwd is not a directory: {}",
            cwd.display()
        )));
    }

    Ok(cwd)
}

pub(super) fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 64
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

#[cfg(test)]
mod tests {
    use super::valid_name;

    #[test]
    fn validates_service_names() {
        assert!(valid_name("web"));
        assert!(valid_name("my-service_1.2"));
        assert!(!valid_name(""));
        assert!(!valid_name("bad/name"));
        assert!(!valid_name("with space"));
        assert!(!valid_name(&"x".repeat(65)));
    }
}
