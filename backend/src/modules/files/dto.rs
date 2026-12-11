use serde::{Deserialize, Serialize};

use super::list;

#[derive(Deserialize)]
pub(super) struct PathQuery {
    pub(super) path: Option<String>,
}

#[derive(Deserialize)]
pub(super) struct ListQuery {
    pub(super) page: Option<usize>,
    pub(super) page_size: Option<usize>,
    pub(super) sort: Option<String>,
    pub(super) order: Option<String>,
}

#[derive(Deserialize)]
pub(super) struct RenameQuery {
    pub(super) from: Option<String>,
    pub(super) to: Option<String>,
}

#[derive(Deserialize)]
pub(super) struct DeleteQuery {
    pub(super) path: Option<String>,
    pub(super) recursive: Option<String>,
}

#[derive(Deserialize)]
pub(super) struct UploadQuery {
    pub(super) path: Option<String>,
    pub(super) overwrite: Option<String>,
}

#[derive(Serialize)]
pub(super) struct FileEntry {
    pub(super) name: String,
    pub(super) path: String,
    pub(super) is_dir: bool,
    pub(super) size: u64,
    pub(super) modified: Option<u64>,
    pub(super) thumbnail_type: Option<&'static str>,
}

#[derive(Serialize)]
pub(super) struct ListResponse {
    pub(super) path: String,
    pub(super) entries: Vec<FileEntry>,
    pub(super) total: usize,
    pub(super) page: usize,
    pub(super) page_size: usize,
    pub(super) has_more: bool,
}

impl From<list::DirEntry> for FileEntry {
    fn from(entry: list::DirEntry) -> Self {
        Self {
            name: entry.name,
            path: entry.path,
            is_dir: entry.is_dir,
            size: entry.size,
            modified: entry.modified,
            thumbnail_type: entry.thumbnail_type,
        }
    }
}

#[derive(Serialize)]
pub(super) struct UploadResponse {
    pub(super) path: String,
    pub(super) size: u64,
    pub(super) overwritten: bool,
}

#[derive(Serialize)]
pub(super) struct MkdirResponse {
    pub(super) path: String,
}

#[derive(Serialize)]
pub(super) struct RenameResponse {
    pub(super) from: String,
    pub(super) to: String,
}

#[derive(Serialize)]
pub(super) struct DeleteResponse {
    pub(super) path: String,
    pub(super) recursive: bool,
}
