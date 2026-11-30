use std::sync::Arc;

use tokio::{
    io::{AsyncRead, AsyncReadExt, BufReader},
    sync::Mutex,
};

use crate::core::{
    error::AppError,
    services::{LogBuffer, LogLine, LogStream, ServiceRecord, MAX_LINE_BYTES, MAX_LOG_LINES},
};

use super::ServiceMap;

pub(super) async fn record(services: &ServiceMap, name: &str) -> Result<ServiceRecord, AppError> {
    let services = services.lock().await;
    services
        .get(name)
        .cloned()
        .ok_or_else(|| AppError::NotFound(format!("service not found: {name}")))
}

pub(super) struct TailOutcome {
    pub total: usize,
    pub lines: Vec<LogLine>,
}

pub(super) async fn tail(
    services: &ServiceMap,
    name: &str,
    requested: usize,
) -> Result<TailOutcome, AppError> {
    let record = record(services, name).await?;
    let logs = record.logs.lock().await;

    Ok(TailOutcome {
        total: logs.len(),
        lines: logs.tail(requested.min(MAX_LOG_LINES)),
    })
}

pub(super) async fn clear(services: &ServiceMap, name: &str) -> Result<(), AppError> {
    let record = record(services, name).await?;
    record.logs.lock().await.clear();
    Ok(())
}

pub(super) async fn capture<R>(reader: R, logs: Arc<Mutex<LogBuffer>>, stream: LogStream)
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
