use std::fs;

use crate::core::error::AppError;

use super::parsers::parse_stat;

#[derive(Debug)]
pub(super) struct ProcessSnapshot {
    pub pid: u32,
    pub ppid: u32,
    pub name: String,
    pub state: char,
    pub cmdline: String,
}

pub(super) fn collect() -> Vec<ProcessSnapshot> {
    let Ok(entries) = fs::read_dir("/proc") else {
        return Vec::new();
    };

    let mut processes: Vec<ProcessSnapshot> = entries
        .flatten()
        .filter_map(|entry| entry.file_name().to_str()?.parse::<u32>().ok())
        .filter_map(read_process)
        .collect();

    processes.sort_by_key(|process| process.pid);
    processes
}

fn read_process(pid: u32) -> Option<ProcessSnapshot> {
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

    Some(ProcessSnapshot {
        pid,
        ppid,
        name,
        state,
        cmdline,
    })
}

pub(super) fn stop_process(pid: u32, signal: i32) -> Result<(), AppError> {
    let result = unsafe { libc::kill(pid as libc::pid_t, signal) };

    if result == -1 {
        let error = std::io::Error::last_os_error();
        return Err(AppError::Internal(format!(
            "failed to signal process {pid}: {error}"
        )));
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{collect, read_process};

    #[test]
    fn collect_returns_processes_sorted_by_pid() {
        let processes = collect();

        let mut previous_pid: Option<u32> = None;
        for process in processes {
            assert!(previous_pid.map_or(true, |pid| pid < process.pid));
            previous_pid = Some(process.pid);
        }
    }

    #[test]
    fn read_process_returns_kernel_init() {
        let process = read_process(1).expect("process 1 should be readable");

        assert_eq!(process.pid, 1);
        assert!(!process.name.is_empty());
        assert!(!process.cmdline.is_empty());
    }
}