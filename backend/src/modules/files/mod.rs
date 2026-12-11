pub mod routes;

mod delete;
mod download;
mod dto;
mod list;
mod mkdir;
mod path;
mod range;
mod rename;
mod thumbnail;
mod upload;

use crate::state::AppState;

pub(crate) fn spawn_background_tasks(state: AppState) {
    thumbnail::spawn_pruner(state);
}
