use serde::Serialize;

use super::{
    info::{BatteryStats, DiskStats, SystemSnapshot},
    parsers::MemoryStats,
    processes::ProcessSnapshot,
};

#[derive(Serialize)]
pub(super) struct ProcessInfo {
    pub(super) pid: u32,
    pub(super) ppid: u32,
    pub(super) name: String,
    pub(super) state: char,
    pub(super) cmdline: String,
}

impl From<ProcessSnapshot> for ProcessInfo {
    fn from(process: ProcessSnapshot) -> Self {
        Self {
            pid: process.pid,
            ppid: process.ppid,
            name: process.name,
            state: process.state,
            cmdline: process.cmdline,
        }
    }
}

#[derive(Serialize)]
pub(super) struct ProcessesResponse {
    pub(super) count: usize,
    pub(super) processes: Vec<ProcessInfo>,
}

#[derive(Debug, Serialize)]
pub(super) struct ProcessActionResponse {
    pub(super) pid: u32,
    pub(super) action: &'static str,
}

#[derive(Serialize)]
pub(super) struct MemoryInfo {
    pub(super) total_bytes: u64,
    pub(super) available_bytes: u64,
    pub(super) used_bytes: u64,
}

impl From<MemoryStats> for MemoryInfo {
    fn from(memory: MemoryStats) -> Self {
        Self {
            total_bytes: memory.total_bytes,
            available_bytes: memory.available_bytes,
            used_bytes: memory.used_bytes,
        }
    }
}

#[derive(Serialize)]
pub(super) struct DiskInfo {
    pub(super) total_bytes: u64,
    pub(super) available_bytes: u64,
    pub(super) used_bytes: u64,
}

impl From<DiskStats> for DiskInfo {
    fn from(disk: DiskStats) -> Self {
        Self {
            total_bytes: disk.total_bytes,
            available_bytes: disk.available_bytes,
            used_bytes: disk.used_bytes,
        }
    }
}

#[derive(Serialize)]
pub(super) struct BatteryInfo {
    pub(super) capacity_percent: u8,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) status: Option<String>,
}

impl From<BatteryStats> for BatteryInfo {
    fn from(battery: BatteryStats) -> Self {
        Self {
            capacity_percent: battery.capacity_percent,
            status: battery.status,
        }
    }
}

#[derive(Serialize)]
pub(super) struct SystemInfo {
    pub(super) hostname: String,
    pub(super) os: &'static str,
    pub(super) arch: &'static str,
    pub(super) kernel: String,
    pub(super) cpu_count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) uptime_seconds: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) load_average: Option<[f64; 3]>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) memory: Option<MemoryInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) disk: Option<DiskInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) battery: Option<BatteryInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) temperature_celsius: Option<f64>,
}

impl From<SystemSnapshot> for SystemInfo {
    fn from(snapshot: SystemSnapshot) -> Self {
        Self {
            hostname: snapshot.hostname,
            os: snapshot.os,
            arch: snapshot.arch,
            kernel: snapshot.kernel,
            cpu_count: snapshot.cpu_count,
            uptime_seconds: snapshot.uptime_seconds,
            load_average: snapshot.load_average,
            memory: snapshot.memory.map(MemoryInfo::from),
            disk: snapshot.disk.map(DiskInfo::from),
            battery: snapshot.battery.map(BatteryInfo::from),
            temperature_celsius: snapshot.temperature_celsius,
        }
    }
}
