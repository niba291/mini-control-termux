use std::convert::Infallible;

use axum::response::sse::{Event, KeepAlive, Sse};
use futures_util::{stream, Stream, StreamExt};
use tokio::sync::broadcast;

use crate::core::{
    error::AppError,
    services::{LogLine, MAX_LOG_LINES},
};

use super::{ServiceMap, logs};

pub(super) async fn open(
    services: &ServiceMap,
    name: &str,
    requested: usize,
) -> Result<Sse<impl Stream<Item = Result<Event, Infallible>> + use<>>, AppError> {
    let record = logs::record(services, name).await?;

    let buffer = record.logs.lock().await;
    let receiver = buffer.subscribe();
    let history = buffer.tail(requested.min(MAX_LOG_LINES));
    drop(buffer);

    let last_seq = history.last().map(|line| line.seq);

    let history_stream = stream::iter(
        history
            .into_iter()
            .map(|line| Ok::<_, Infallible>(log_event(&line))),
    );

    let live_stream: stream::BoxStream<'static, Result<Event, Infallible>> = match receiver {
        Some(receiver) => Box::pin(stream::unfold(receiver, move |mut receiver| async move {
            loop {
                match receiver.recv().await {
                    Ok(line) => {
                        if last_seq.is_some_and(|last| line.seq <= last) {
                            continue;
                        }
                        return Some((Ok(log_event(&line)), receiver));
                    }
                    Err(broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(broadcast::error::RecvError::Closed) => return None,
                }
            }
        })),
        None => Box::pin(stream::empty()),
    };

    Ok(Sse::new(history_stream.chain(live_stream)).keep_alive(KeepAlive::default()))
}

fn log_event(line: &LogLine) -> Event {
    let data = serde_json::to_string(line).unwrap_or_else(|_| "{}".to_string());
    Event::default().event("log").data(data)
}
