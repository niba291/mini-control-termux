use std::{
    convert::Infallible,
    path::{Path, PathBuf},
    process::Stdio,
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};

use axum::{
    extract::{rejection::JsonRejection, Path as AxumPath, Query, State},
    http::StatusCode,
    response::sse::{Event, KeepAlive, Sse},
    routing::{delete, get, post},
    Json, Router,
};
use futures_util::{stream, Stream, StreamExt};
use serde::{Deserialize, Serialize};
use tokio::{
    fs,
    io::{AsyncRead, AsyncReadExt, BufReader},
    process::Command,
    sync::{broadcast, Mutex},
};

use crate::{
    core::{
        error::AppError,
        services::{
            LogBuffer, LogLine, LogStream, ServiceRecord, ServiceStatus, MAX_LINE_BYTES,
            MAX_LOG_LINES,
        },
    },
    state::AppState,
};

#[derive(Serialize)]
struct ServicesResponse {
    services: Vec<ServiceRecord>,
}

async fn list_services(State(state): State<AppState>) -> Json<ServicesResponse> {
    let mut services: Vec<ServiceRecord> = state
        .services()
        .lock()
        .await
        .values()
        .cloned()
        .collect();

    services.sort_by(|a, b| a.name.cmp(&b.name));

    Json(ServicesResponse { services })
}

#[derive(Deserialize)]
struct StartRequest {
    name: String,
    command: String,
    cwd: Option<String>,
}

async fn start_service(
    State(state): State<AppState>,
    payload: Result<Json<StartRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<ServiceRecord>), AppError> {
    let Json(request) =
        payload.map_err(|rejection| AppError::BadRequest(rejection.body_text()))?;

    let name = request.name.trim();
    if !valid_name(name) {
        return Err(AppError::BadRequest(
            "invalid `name`: use 1-64 letters, digits, '.', '_' or '-'".to_string(),
        ));
    }

    let command_line = request.command.trim();
    if command_line.is_empty() {
        return Err(AppError::BadRequest(
            "`command` must not be empty".to_string(),
        ));
    }

    let cwd = resolve_cwd(&state, request.cwd.as_deref()).await?;
    let mut services = state.services().lock().await;

    if let Some(existing) = services.get(name) {
        if matches!(existing.status, ServiceStatus::Running) {
            return Err(AppError::Conflict(format!(
                "service already running: {name}"
            )));
        }
    }

    let mut command = Command::new("sh");
    command
        .arg("-c")
        .arg(command_line)
        .current_dir(&cwd)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = command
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

    services.insert(name.to_string(), record.clone());
    drop(services);

    let logs = record.logs.clone();
    if let Some(stdout) = stdout {
        tokio::spawn(capture(stdout, logs.clone(), LogStream::Stdout));
    }
    if let Some(stderr) = stderr {
        tokio::spawn(capture(stderr, logs, LogStream::Stderr));
    }

    let services = state.services().clone();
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

    Ok((StatusCode::CREATED, Json(record)))
}

async fn stop_service(
    State(state): State<AppState>,
    AxumPath(name): AxumPath<String>,
) -> Result<Json<ServiceRecord>, AppError> {
    let mut services = state.services().lock().await;

    let record = services
        .get_mut(&name)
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
            return Ok(Json(record.clone()));
        }

        return Err(AppError::Internal(format!(
            "failed to stop `{name}`: {err}"
        )));
    }

    Ok(Json(record.clone()))
}

#[derive(Serialize)]
struct DeleteResponse {
    name: String,
}

async fn delete_service(
    State(state): State<AppState>,
    AxumPath(name): AxumPath<String>,
) -> Result<Json<DeleteResponse>, AppError> {
    let mut services = state.services().lock().await;

    match services.get(&name) {
        None => return Err(AppError::NotFound(format!("service not found: {name}"))),
        Some(record) if matches!(record.status, ServiceStatus::Running) => {
            return Err(AppError::Conflict(format!(
                "stop the service first: {name}"
            )));
        }
        _ => {}
    }

    let removed = services.remove(&name);
    drop(services);

    if let Some(record) = removed {
        record.logs.lock().await.close();
    }

    Ok(Json(DeleteResponse { name }))
}

async fn capture<R>(reader: R, logs: Arc<Mutex<LogBuffer>>, stream: LogStream)
where
    R: AsyncRead + Unpin,
{
    let mut reader = BufReader::new(reader);
    let mut chunk = [0u8; 4096];
    let mut pending: Vec<u8> = Vec::new();

    loop {
        let read = match reader.read(&mut chunk).await {
            Ok(0) => break,
            Ok(read) => read,
            Err(_) => break,
        };

        for &byte in &chunk[..read] {
            if byte == b'\n' {
                push_log(&logs, &stream, &pending).await;
                pending.clear();
            } else if pending.len() < MAX_LINE_BYTES {
                pending.push(byte);
            }
        }
    }

    if !pending.is_empty() {
        push_log(&logs, &stream, &pending).await;
    }
}

async fn push_log(logs: &Arc<Mutex<LogBuffer>>, stream: &LogStream, bytes: &[u8]) {
    let line = String::from_utf8_lossy(bytes)
        .trim_end_matches('\r')
        .to_string();

    logs.lock().await.push(stream.clone(), line);
}

#[derive(Deserialize)]
struct LogsQuery {
    lines: Option<String>,
}

#[derive(Serialize)]
struct LogsResponse {
    name: String,
    total: usize,
    returned: usize,
    lines: Vec<LogLine>,
}

async fn service_logs(
    State(state): State<AppState>,
    AxumPath(name): AxumPath<String>,
    Query(query): Query<LogsQuery>,
) -> Result<Json<LogsResponse>, AppError> {
    let requested = match query.lines.as_deref() {
        None => 200,
        Some(value) => value
            .parse::<usize>()
            .map_err(|_| AppError::BadRequest(format!("invalid `lines` value: {value}")))?,
    };

    if requested == 0 {
        return Err(AppError::BadRequest(
            "`lines` must be greater than 0".to_string(),
        ));
    }

    let record = {
        let services = state.services().lock().await;
        services
            .get(&name)
            .cloned()
            .ok_or_else(|| AppError::NotFound(format!("service not found: {name}")))?
    };

    let logs = record.logs.lock().await;
    let total = logs.len();
    let lines = logs.tail(requested.min(MAX_LOG_LINES));

    Ok(Json(LogsResponse {
        name,
        total,
        returned: lines.len(),
        lines,
    }))
}

#[derive(Serialize)]
struct ClearLogsResponse {
    name: String,
    cleared: bool,
}

async fn clear_logs(
    State(state): State<AppState>,
    AxumPath(name): AxumPath<String>,
) -> Result<Json<ClearLogsResponse>, AppError> {
    let record = {
        let services = state.services().lock().await;
        services
            .get(&name)
            .cloned()
            .ok_or_else(|| AppError::NotFound(format!("service not found: {name}")))?
    };

    record.logs.lock().await.clear();

    Ok(Json(ClearLogsResponse {
        name,
        cleared: true,
    }))
}

fn log_event(line: &LogLine) -> Event {
    let data = serde_json::to_string(line).unwrap_or_else(|_| "{}".to_string());
    Event::default().event("log").data(data)
}

async fn stream_logs(
    State(state): State<AppState>,
    AxumPath(name): AxumPath<String>,
    Query(query): Query<LogsQuery>,
) -> Result<Sse<impl Stream<Item = Result<Event, Infallible>>>, AppError> {
    let requested = match query.lines.as_deref() {
        None => 50,
        Some(value) => value
            .parse::<usize>()
            .map_err(|_| AppError::BadRequest(format!("invalid `lines` value: {value}")))?,
    };
    let requested = requested.min(MAX_LOG_LINES);

    let record = {
        let services = state.services().lock().await;
        services
            .get(&name)
            .cloned()
            .ok_or_else(|| AppError::NotFound(format!("service not found: {name}")))?
    };

    let logs = record.logs.lock().await;
    let receiver = logs.subscribe();
    let history = logs.tail(requested);
    drop(logs);

    let last_seq = history.last().map(|line| line.seq);

    let history_stream = stream::iter(
        history
            .into_iter()
            .map(|line| Ok::<_, Infallible>(log_event(&line))),
    );

    let live_stream: stream::BoxStream<'static, Result<Event, Infallible>> = match receiver {
        Some(receiver) => Box::pin(stream::unfold(
            receiver,
            move |mut receiver| async move {
                loop {
                    match receiver.recv().await {
                        Ok(line) => {
                            if last_seq.is_some_and(|last| line.seq <= last) {
                                continue;
                            }
                            return Some((Ok(log_event(&line)), receiver));
                        }
                        Err(broadcast::error::RecvError::Lagged(_)) => continue,
                        Err(broadcast::error::RecvError::Closed) => return None,
                    }
                }
            },
        )),
        None => Box::pin(stream::empty()),
    };

    Ok(Sse::new(history_stream.chain(live_stream)).keep_alive(KeepAlive::default()))
}

async fn resolve_cwd(state: &AppState, cwd: Option<&str>) -> Result<PathBuf, AppError> {
    let root = state.root();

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

fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 64
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list_services).post(start_service))
        .route("/{name}/stop", post(stop_service))
        .route("/{name}/logs", get(service_logs).delete(clear_logs))
        .route("/{name}/logs/stream", get(stream_logs))
        .route("/{name}", delete(delete_service))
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
