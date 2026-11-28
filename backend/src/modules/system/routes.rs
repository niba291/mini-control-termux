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

async fn list_processes() -> Result<Json<ProcessesResponse>, AppError> {    let processes = tokio::task::spawn_blocking(collect_processes)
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

#[derive(Serialize)]
struct MemoryInfo {
    total_bytes: u64,
    available_bytes: u64,
    used_bytes: u64,
}

#[derive(Serialize)]
struct BatteryInfo {
    capacity_percent: u8,
    #[serde(skip_serializing_if = "Option::is_none")]
    status: Option<String>,
}

#[derive(Serialize)]
struct SystemInfo {
    hostname: String,
    os: &'static str,
    arch: &'static str,
    kernel: String,
    cpu_count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    uptime_seconds: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    load_average: Option<[f64; 3]>,
    #[serde(skip_serializing_if = "Option::is_none")]
    memory: Option<MemoryInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    battery: Option<BatteryInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    temperature_celsius: Option<f64>,
}

async fn system_info() -> Result<Json<SystemInfo>, AppError> {
    let info = tokio::task::spawn_blocking(collect_info)
        .await
        .map_err(|err| AppError::Internal(format!("system info failed: {err}")))?;

    Ok(Json(info))
}

fn collect_info() -> SystemInfo {
    SystemInfo {
        hostname: read_trim("/proc/sys/kernel/hostname").unwrap_or_else(|| "unknown".to_string()),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        kernel: read_trim("/proc/sys/kernel/osrelease").unwrap_or_else(|| "unknown".to_string()),
        cpu_count: std::thread::available_parallelism()
            .map(|count| count.get())
            .unwrap_or(0),
        uptime_seconds: read_trim("/proc/uptime").and_then(|text| parse_uptime(&text)),
        load_average: read_trim("/proc/loadavg").and_then(|text| parse_loadavg(&text)),
        memory: read_trim("/proc/meminfo").and_then(|text| parse_meminfo(&text)),
        battery: read_battery(),
        temperature_celsius: read_temperature(),
    }
}

fn read_trim(path: &str) -> Option<String> {
    fs::read_to_string(path)
        .ok()
        .map(|text| text.trim().to_string())
}

fn parse_uptime(text: &str) -> Option<u64> {
    let seconds = text.split_whitespace().next()?.parse::<f64>().ok()?;
    Some(seconds as u64)
}

fn parse_loadavg(text: &str) -> Option<[f64; 3]> {
    let mut values = text.split_whitespace();
    let one = values.next()?.parse().ok()?;
    let five = values.next()?.parse().ok()?;
    let fifteen = values.next()?.parse().ok()?;
    Some([one, five, fifteen])
}

fn parse_meminfo(text: &str) -> Option<MemoryInfo> {
    let mut total = None;
    let mut available = None;
    let mut free = None;

    for line in text.lines() {
        let Some((key, value)) = line.split_once(':') else {
            continue;
        };
        let Some(kb) = value
            .split_whitespace()
            .next()
            .and_then(|value| value.parse::<u64>().ok())
        else {
            continue;
        };

        match key {
            "MemTotal" => total = Some(kb * 1024),
            "MemAvailable" => available = Some(kb * 1024),
            "MemFree" => free = Some(kb * 1024),
            _ => {}
        }
    }

    let total = total?;
    let available = available.or(free).unwrap_or(0);

    Some(MemoryInfo {
        total_bytes: total,
        available_bytes: available,
        used_bytes: total.saturating_sub(available),
    })
}

fn read_battery() -> Option<BatteryInfo> {
    let entries = fs::read_dir("/sys/class/power_supply").ok()?;

    for entry in entries.flatten() {
        let dir = entry.path();

        let Ok(kind) = fs::read_to_string(dir.join("type")) else {
            continue;
        };
        if kind.trim() != "Battery" {
            continue;
        }

        let Ok(capacity) = fs::read_to_string(dir.join("capacity")) else {
            continue;
        };
        let Ok(capacity_percent) = capacity.trim().parse::<u8>() else {
            continue;
        };

        let status = fs::read_to_string(dir.join("status"))
            .ok()
            .map(|status| status.trim().to_string());

        return Some(BatteryInfo {
            capacity_percent,
            status,
        });
    }

    None
}

fn read_temperature() -> Option<f64> {
    const PATHS: [&str; 3] = [
        "/sys/class/thermal/thermal_zone0/temp",
        "/sys/class/thermal/thermal_zone1/temp",
        "/sys/class/hwmon/hwmon0/temp1_input",
    ];

    PATHS
        .iter()
        .find_map(|path| read_trim(path).and_then(|text| parse_temperature(&text)))
}

fn parse_temperature(text: &str) -> Option<f64> {
    let millidegrees = text.trim().parse::<f64>().ok()?;
    if millidegrees <= 0.0 {
        return None;
    }

    Some((millidegrees / 1000.0 * 10.0).round() / 10.0)
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/processes", get(list_processes))
        .route("/info", get(system_info))
}

#[cfg(test)]
mod tests {
    use super::{
        parse_loadavg, parse_meminfo, parse_stat, parse_temperature, parse_uptime,
    };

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

    #[test]
    fn parses_uptime_seconds() {
        assert_eq!(parse_uptime("12345.67 98765.43"), Some(12345));
        assert_eq!(parse_uptime(""), None);
    }

    #[test]
    fn parses_load_average() {
        assert_eq!(
            parse_loadavg("0.50 0.40 0.30 1/123 456"),
            Some([0.5, 0.4, 0.3])
        );
        assert_eq!(parse_loadavg("0.50 0.40"), None);
    }

    #[test]
    fn parses_meminfo_in_bytes() {
        let text = "\
MemTotal:       16384000 kB
MemFree:         1000000 kB
MemAvailable:    8000000 kB
";
        let memory = parse_meminfo(text).expect("meminfo should parse");

        assert_eq!(memory.total_bytes, 16_384_000 * 1024);
        assert_eq!(memory.available_bytes, 8_000_000 * 1024);
        assert_eq!(memory.used_bytes, (16_384_000 - 8_000_000) * 1024);
    }

    #[test]
    fn meminfo_falls_back_to_memfree() {
        let text = "MemTotal: 1000 kB\nMemFree: 250 kB\n";
        let memory = parse_meminfo(text).expect("meminfo should parse");

        assert_eq!(memory.available_bytes, 250 * 1024);
        assert_eq!(memory.used_bytes, 750 * 1024);
    }

    #[test]
    fn parses_temperature_from_millidegrees() {
        assert_eq!(parse_temperature("38500\n"), Some(38.5));
        assert_eq!(parse_temperature("0"), None);
        assert_eq!(parse_temperature("nope"), None);
    }
}
