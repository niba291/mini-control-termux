pub(super) fn parse_stat(stat: &str) -> Option<(String, char, u32)> {
    let open = stat.find('(')?;
    let close = stat.rfind(')')?;

    let name = stat.get(open + 1..close)?.to_string();
    let rest = stat.get(close + 1..)?.trim_start();

    let mut fields = rest.split_whitespace();
    let state = fields.next()?.chars().next()?;
    let ppid = fields.next()?.parse().ok()?;

    Some((name, state, ppid))
}

pub(super) fn parse_uptime(text: &str) -> Option<u64> {
    let seconds = text.split_whitespace().next()?.parse::<f64>().ok()?;
    Some(seconds as u64)
}

pub(super) fn parse_loadavg(text: &str) -> Option<[f64; 3]> {
    let mut values = text.split_whitespace();
    let one = values.next()?.parse().ok()?;
    let five = values.next()?.parse().ok()?;
    let fifteen = values.next()?.parse().ok()?;
    Some([one, five, fifteen])
}

#[derive(Debug)]
pub(super) struct MemoryStats {
    pub total_bytes: u64,
    pub available_bytes: u64,
    pub used_bytes: u64,
}

pub(super) fn parse_meminfo(text: &str) -> Option<MemoryStats> {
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

    Some(MemoryStats {
        total_bytes: total,
        available_bytes: available,
        used_bytes: total.saturating_sub(available),
    })
}

pub(super) fn parse_temperature(text: &str) -> Option<f64> {
    let millidegrees = text.trim().parse::<f64>().ok()?;
    if millidegrees <= 0.0 {
        return None;
    }

    Some((millidegrees / 1000.0 * 10.0).round() / 10.0)
}
