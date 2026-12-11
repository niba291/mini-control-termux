use std::{fs, path::Path};

use super::parsers::{MemoryStats, parse_loadavg, parse_meminfo, parse_temperature, parse_uptime};

#[derive(Debug)]
pub(super) struct BatteryStats {
    pub capacity_percent: u8,
    pub status: Option<String>,
}

#[derive(Debug)]
pub(super) struct DiskStats {
    pub total_bytes: u64,
    pub available_bytes: u64,
    pub used_bytes: u64,
}

#[derive(Debug)]
pub(super) struct SystemSnapshot {
    pub hostname: String,
    pub os: &'static str,
    pub arch: &'static str,
    pub kernel: String,
    pub cpu_count: usize,
    pub uptime_seconds: Option<u64>,
    pub load_average: Option<[f64; 3]>,
    pub memory: Option<MemoryStats>,
    pub disk: Option<DiskStats>,
    pub battery: Option<BatteryStats>,
    pub temperature_celsius: Option<f64>,
}

pub(super) fn collect(root: &Path) -> SystemSnapshot {
    SystemSnapshot {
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
        disk: read_disk(root),
        battery: read_battery(),
        temperature_celsius: read_temperature(),
    }
}

#[cfg(unix)]
fn read_disk(path: &Path) -> Option<DiskStats> {
    use std::{ffi::CString, os::unix::ffi::OsStrExt};

    fn to_u64<T: Into<u64>>(value: T) -> u64 {
        value.into()
    }

    let path = CString::new(path.as_os_str().as_bytes()).ok()?;
    let mut stats = std::mem::MaybeUninit::<libc::statvfs>::zeroed();
    let result = unsafe { libc::statvfs(path.as_ptr(), stats.as_mut_ptr()) };
    if result != 0 {
        return None;
    }

    let stats = unsafe { stats.assume_init() };
    let block_size = if stats.f_frsize == 0 {
        to_u64(stats.f_bsize)
    } else {
        to_u64(stats.f_frsize)
    };
    let total_bytes = to_u64(stats.f_blocks).saturating_mul(block_size);
    let free_bytes = to_u64(stats.f_bfree).saturating_mul(block_size);
    let available_bytes = to_u64(stats.f_bavail)
        .saturating_mul(block_size)
        .min(total_bytes);

    Some(DiskStats {
        total_bytes,
        available_bytes,
        used_bytes: total_bytes.saturating_sub(free_bytes),
    })
}

#[cfg(not(unix))]
fn read_disk(_path: &Path) -> Option<DiskStats> {
    None
}

fn read_trim(path: &str) -> Option<String> {
    fs::read_to_string(path)
        .ok()
        .map(|text| text.trim().to_string())
}

fn read_battery() -> Option<BatteryStats> {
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

        return Some(BatteryStats {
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

#[cfg(all(test, unix))]
mod tests {
    use super::read_disk;
    use std::path::Path;

    #[test]
    fn reads_disk_capacity_for_existing_filesystem() {
        let disk = read_disk(Path::new("/")).expect("root filesystem stats should be available");

        assert!(disk.total_bytes > 0);
        assert!(disk.available_bytes <= disk.total_bytes);
        assert!(disk.used_bytes <= disk.total_bytes);
    }
}
