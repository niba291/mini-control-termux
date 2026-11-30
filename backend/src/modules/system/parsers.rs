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
