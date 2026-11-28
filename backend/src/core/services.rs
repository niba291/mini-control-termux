use std::{collections::VecDeque, sync::Arc};

use serde::Serialize;
use tokio::sync::{broadcast, Mutex};

pub const MAX_LOG_LINES: usize = 500;
pub const MAX_LOG_BYTES: usize = 64 * 1024;
pub const MAX_LINE_BYTES: usize = 4096;
pub const LOG_CHANNEL_CAPACITY: usize = 256;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum LogStream {
    Stdout,
    Stderr,
}

#[derive(Debug, Clone, Serialize)]
pub struct LogLine {
    pub seq: u64,
    pub stream: LogStream,
    pub line: String,
}

#[derive(Debug)]
pub struct LogBuffer {
    lines: VecDeque<LogLine>,
    bytes: usize,
    next_seq: u64,
    sender: Option<broadcast::Sender<LogLine>>,
}

impl Default for LogBuffer {
    fn default() -> Self {
        Self::new()
    }
}

impl LogBuffer {
    pub fn new() -> Self {
        let (sender, _receiver) = broadcast::channel(LOG_CHANNEL_CAPACITY);

        Self {
            lines: VecDeque::new(),
            bytes: 0,
            next_seq: 0,
            sender: Some(sender),
        }
    }

    pub fn subscribe(&self) -> Option<broadcast::Receiver<LogLine>> {
        self.sender.as_ref().map(broadcast::Sender::subscribe)
    }

    pub fn close(&mut self) {
        self.sender = None;
    }

    pub fn push(&mut self, stream: LogStream, line: String) {
        let seq = self.next_seq;
        self.next_seq += 1;

        let entry = LogLine { seq, stream, line };
        self.bytes += entry.line.len();

        if let Some(sender) = &self.sender {
            let _ = sender.send(entry.clone());
        }

        self.lines.push_back(entry);

        while self.lines.len() > MAX_LOG_LINES || self.bytes > MAX_LOG_BYTES {
            let Some(removed) = self.lines.pop_front() else {
                break;
            };
            self.bytes = self.bytes.saturating_sub(removed.line.len());
        }
    }

    pub fn tail(&self, count: usize) -> Vec<LogLine> {
        let skip = self.lines.len().saturating_sub(count);
        self.lines.iter().skip(skip).cloned().collect()
    }

    pub fn len(&self) -> usize {
        self.lines.len()
    }

    pub fn clear(&mut self) {
        self.lines.clear();
        self.bytes = 0;
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct ServiceRecord {
    pub name: String,
    pub command: String,
    pub cwd: String,
    pub pid: Option<u32>,
    pub started_at: u64,
    pub status: ServiceStatus,
    #[serde(skip)]
    pub logs: Arc<Mutex<LogBuffer>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum ServiceStatus {
    Running,
    Exited { code: Option<i32> },
    Failed { error: String },
}

#[cfg(test)]
mod tests {
    use super::*;

    fn buffer_with(count: usize) -> LogBuffer {
        let mut buffer = LogBuffer::default();
        for index in 0..count {
            buffer.push(LogStream::Stdout, format!("line {index}"));
        }
        buffer
    }

    #[test]
    fn keeps_only_the_last_lines() {
        let buffer = buffer_with(MAX_LOG_LINES + 10);

        assert_eq!(buffer.len(), MAX_LOG_LINES);

        let tail = buffer.tail(2);
        assert_eq!(tail[0].line, format!("line {}", MAX_LOG_LINES + 8));
        assert_eq!(tail[1].line, format!("line {}", MAX_LOG_LINES + 9));
    }

    #[test]
    fn tail_returns_available_lines() {
        let buffer = buffer_with(3);

        assert_eq!(buffer.tail(10).len(), 3);
        assert_eq!(buffer.tail(1)[0].line, "line 2");
    }

    #[test]
    fn clear_empties_the_buffer() {
        let mut buffer = buffer_with(5);
        buffer.clear();

        assert_eq!(buffer.len(), 0);
    }

    #[test]
    fn enforces_the_byte_cap() {
        let mut buffer = LogBuffer::default();

        for _ in 0..100 {
            buffer.push(LogStream::Stderr, "x".repeat(MAX_LINE_BYTES));
        }

        assert!(buffer.len() <= MAX_LOG_BYTES / MAX_LINE_BYTES);
        assert_eq!(buffer.tail(1).len(), 1);
    }

    #[test]
    fn assigns_increasing_sequence_numbers() {
        let buffer = buffer_with(3);
        let lines = buffer.tail(3);

        assert_eq!(
            lines.iter().map(|line| line.seq).collect::<Vec<_>>(),
            vec![0, 1, 2]
        );
    }

    #[tokio::test]
    async fn closing_ends_subscriptions() {
        let mut buffer = LogBuffer::new();
        let mut receiver = buffer.subscribe().expect("buffer should be open");

        buffer.push(LogStream::Stdout, "hi".to_string());

        let line = receiver.recv().await.expect("line should arrive");
        assert_eq!(line.line, "hi");

        buffer.close();
        assert!(buffer.subscribe().is_none());
        assert!(matches!(
            receiver.recv().await,
            Err(broadcast::error::RecvError::Closed)
        ));
    }
}
