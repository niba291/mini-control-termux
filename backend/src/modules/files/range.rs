#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct ByteRange {
    pub start: u64,
    pub end: u64,
}

impl ByteRange {
    pub fn len(&self) -> u64 {
        self.end - self.start + 1
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum RangeSelection {
    Full,
    Partial(ByteRange),
    Unsatisfiable,
}

pub(super) fn parse(header: Option<&str>, size: u64) -> RangeSelection {
    let Some(header) = header else {
        return RangeSelection::Full;
    };
    let Some((unit, spec)) = header.split_once('=') else {
        return RangeSelection::Full;
    };
    if !unit.trim().eq_ignore_ascii_case("bytes") {
        return RangeSelection::Full;
    }

    let spec = spec.trim();
    if spec.is_empty() || spec.contains(',') {
        return RangeSelection::Full;
    }

    let Some((start, end)) = spec.split_once('-') else {
        return RangeSelection::Full;
    };
    let start = start.trim();
    let end = end.trim();

    if start.is_empty() {
        let Ok(suffix) = end.parse::<u64>() else {
            return RangeSelection::Full;
        };
        if suffix == 0 || size == 0 {
            return RangeSelection::Unsatisfiable;
        }

        return RangeSelection::Partial(ByteRange {
            start: size.saturating_sub(suffix),
            end: size - 1,
        });
    }

    let Ok(start) = start.parse::<u64>() else {
        return RangeSelection::Full;
    };

    let end = if end.is_empty() {
        if size == 0 {
            return RangeSelection::Unsatisfiable;
        }
        size - 1
    } else {
        let Ok(end) = end.parse::<u64>() else {
            return RangeSelection::Full;
        };
        if end < start {
            return RangeSelection::Full;
        }
        end.min(size.saturating_sub(1))
    };

    if start >= size {
        return RangeSelection::Unsatisfiable;
    }

    RangeSelection::Partial(ByteRange { start, end })
}

#[cfg(test)]
mod tests {
    use super::{ByteRange, RangeSelection, parse};

    #[test]
    fn no_header_serves_everything() {
        assert_eq!(parse(None, 1000), RangeSelection::Full);
    }

    #[test]
    fn parses_bounded_range() {
        assert_eq!(
            parse(Some("bytes=0-99"), 1000),
            RangeSelection::Partial(ByteRange { start: 0, end: 99 })
        );
    }

    #[test]
    fn open_ended_range_runs_to_the_end() {
        assert_eq!(
            parse(Some("bytes=100-"), 1000),
            RangeSelection::Partial(ByteRange {
                start: 100,
                end: 999
            })
        );
    }

    #[test]
    fn suffix_range_returns_last_bytes() {
        assert_eq!(
            parse(Some("bytes=-100"), 1000),
            RangeSelection::Partial(ByteRange {
                start: 900,
                end: 999
            })
        );
        assert_eq!(
            parse(Some("bytes=-2000"), 1000),
            RangeSelection::Partial(ByteRange { start: 0, end: 999 })
        );
    }

    #[test]
    fn clamps_end_past_the_file() {
        assert_eq!(
            parse(Some("bytes=500-2000"), 1000),
            RangeSelection::Partial(ByteRange {
                start: 500,
                end: 999
            })
        );
    }

    #[test]
    fn single_byte_range() {
        assert_eq!(
            parse(Some("bytes=0-0"), 1000),
            RangeSelection::Partial(ByteRange { start: 0, end: 0 })
        );
    }

    #[test]
    fn unsatisfiable_ranges() {
        assert_eq!(parse(Some("bytes=1000-"), 1000), RangeSelection::Unsatisfiable);
        assert_eq!(parse(Some("bytes=5000-6000"), 1000), RangeSelection::Unsatisfiable);
        assert_eq!(parse(Some("bytes=-0"), 1000), RangeSelection::Unsatisfiable);
        assert_eq!(parse(Some("bytes=0-"), 0), RangeSelection::Unsatisfiable);
    }

    #[test]
    fn invalid_or_unsupported_ranges_are_ignored() {
        assert_eq!(parse(Some("bytes=abc"), 1000), RangeSelection::Full);
        assert_eq!(parse(Some("bytes=5-2"), 1000), RangeSelection::Full);
        assert_eq!(parse(Some("items=0-10"), 1000), RangeSelection::Full);
        assert_eq!(parse(Some("bytes=0-1,5-6"), 1000), RangeSelection::Full);
        assert_eq!(parse(Some("garbage"), 1000), RangeSelection::Full);
        assert_eq!(parse(Some("bytes="), 1000), RangeSelection::Full);
    }

    #[test]
    fn accepts_uppercase_unit_and_spaces() {
        assert_eq!(
            parse(Some("Bytes = 10 - 19"), 100),
            RangeSelection::Partial(ByteRange {
                start: 10,
                end: 19
            })
        );
    }
}
