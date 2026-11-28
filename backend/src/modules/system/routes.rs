use std::fs;

use axum::{routing::get, Json, Router};
use serde::Serialize;

use crate::{core::error::AppError, state::AppState};

#[derive(Serialize)]
struct ProcessInfo {
    pid: u32,
    ppid: u32,
    name: String,
    state: char,
    cmdline: String,
}

#[derive(Serialize)]
struct ProcessesResponse {
    count: usize,
    processes: Vec<ProcessInfo>,
}

async fn list_processes() -> Result<Json<ProcessesResponse>, AppError> {
    let processes = tokio::task::spawn_blocking(collect_processes)
        .await
        .map_err(|err| AppError::Internal(format!("process scan failed: {err}")))?;

    Ok(Json(ProcessesResponse {
        count: processes.len(),
        processes,
    }))
}

fn collect_processes() -> Vec<ProcessInfo> {
    let Ok(entries) = fs::read_dir("/proc") else {
        return Vec::new();
    };

    let mut processes: Vec<ProcessInfo> = entries
        .flatten()
        .filter_map(|entry| entry.file_name().to_str()?.parse::<u32>().ok())
        .filter_map(read_process)
        .collect();

    processes.sort_by_key(|process| process.pid);
    processes
}

fn read_process(pid: u32) -> Option<ProcessInfo> {
    let base = format!("/proc/{pid}");

    let stat = fs::read_to_string(format!("{base}/stat")).ok()?;
    let (name, state, ppid) = parse_stat(&stat)?;

    let cmdline = fs::read(format!("{base}/cmdline"))
        .ok()
        .map(|bytes| {
            bytes
                .split(|byte| *byte == 0)
                .filter(|part| !part.is_empty())
                .map(|part| String::from_utf8_lossy(part).into_owned())
                .collect::<Vec<_>>()
                .join(" ")
        })
        .filter(|cmdline| !cmdline.is_empty())
        .unwrap_or_else(|| name.clone());

    Some(ProcessInfo {
        pid,
        ppid,
        name,
        state,
        cmdline,
    })
}

fn parse_stat(stat: &str) -> Option<(String, char, u32)> {
    let open = stat.find('(')?;
    let close = stat.rfind(')')?;

    let name = stat.get(open + 1..close)?.to_string();
    let rest = stat.get(close + 1..)?.trim_start();

    let mut fields = rest.split_whitespace();
    let state = fields.next()?.chars().next()?;
    let ppid = fields.next()?.parse().ok()?;

    Some((name, state, ppid))
}

pub fn router() -> Router<AppState> {
    Router::new().route("/processes", get(list_processes))
}

#[cfg(test)]
mod tests {
    use super::parse_stat;

    #[test]
    fn parses_comm_with_spaces_and_parentheses() {
        let stat = "123 (my (weird) name) S 42 1 1 0 -1 4194560 100 0 0 0";
        let (name, state, ppid) = parse_stat(stat).expect("stat should parse");

        assert_eq!(name, "my (weird) name");
        assert_eq!(state, 'S');
        assert_eq!(ppid, 42);
    }

    #[test]
    fn parses_plain_stat() {
        let stat = "1 (systemd) S 0 1 1 0 -1 4194560";
        let (name, state, ppid) = parse_stat(stat).expect("stat should parse");

        assert_eq!(name, "systemd");
        assert_eq!(state, 'S');
        assert_eq!(ppid, 0);
    }

    #[test]
    fn rejects_malformed_stat() {
        assert!(parse_stat("").is_none());
        assert!(parse_stat("123 without-parens").is_none());
        assert!(parse_stat("123 (only-name)").is_none());
    }
}
