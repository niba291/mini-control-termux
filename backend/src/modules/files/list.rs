use std::{
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

use tokio::fs;

use crate::core::error::AppError;

use super::path::{io_error, resolve};

pub const DEFAULT_PAGE_SIZE: usize = 200;
pub const MAX_PAGE_SIZE: usize = 1000;

#[derive(Debug, Clone, Copy)]
pub struct Pagination {
    pub page: usize,
    pub size: usize,
}

impl Pagination {
    pub fn new(page: Option<usize>, page_size: Option<usize>) -> Self {
        Self {
            page: page.unwrap_or(1).max(1),
            size: page_size
                .unwrap_or(DEFAULT_PAGE_SIZE)
                .clamp(1, MAX_PAGE_SIZE),
        }
    }
}

#[derive(Debug)]
pub struct DirEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub modified: Option<u64>,
}

#[derive(Debug)]
pub struct ListOutcome {
    pub path: String,
    pub entries: Vec<DirEntry>,
    pub total: usize,
    pub page: usize,
    pub page_size: usize,
    pub has_more: bool,
}

struct PendingEntry {
    name: String,
    path: PathBuf,
    is_dir: bool,
}

pub async fn list(
    root: &Path,
    path: Option<&str>,
    pagination: Pagination,
) -> Result<ListOutcome, AppError> {
    let requested = match path.filter(|path| !path.is_empty()) {
        Some(path) => resolve(root, path),
        None => root.to_path_buf(),
    };

    let dir = fs::canonicalize(&requested)
        .await
        .map_err(|err| io_error(err, &requested))?;

    if !dir.starts_with(root) {
        return Err(AppError::Forbidden(format!(
            "path outside the allowed root: {}",
            requested.display()
        )));
    }

    let metadata = fs::metadata(&dir)
        .await
        .map_err(|err| io_error(err, &dir))?;

    if !metadata.is_dir() {
        return Err(AppError::BadRequest(format!(
            "not a directory: {}",
            dir.display()
        )));
    }

    let mut read_dir = fs::read_dir(&dir).await.map_err(|err| io_error(err, &dir))?;
    let mut pending = Vec::new();

    while let Some(entry) = read_dir
        .next_entry()
        .await
        .map_err(|err| io_error(err, &dir))?
    {
        let file_type = entry
            .file_type()
            .await
            .map_err(|err| io_error(err, &entry.path()))?;

        pending.push(PendingEntry {
            name: entry.file_name().to_string_lossy().into_owned(),
            path: entry.path(),
            is_dir: file_type.is_dir(),
        });
    }

    pending.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    let total = pending.len();
    let start = pagination
        .page
        .saturating_sub(1)
        .saturating_mul(pagination.size)
        .min(total);
    let end = start.saturating_add(pagination.size).min(total);
    let has_more = end < total;

    let mut entries = Vec::with_capacity(end - start);
    for pending_entry in pending.into_iter().skip(start).take(end - start) {
        entries.push(describe(pending_entry).await?);
    }

    Ok(ListOutcome {
        path: dir.to_string_lossy().into_owned(),
        entries,
        total,
        page: pagination.page,
        page_size: pagination.size,
        has_more,
    })
}

async fn describe(entry: PendingEntry) -> Result<DirEntry, AppError> {
    let metadata = fs::symlink_metadata(&entry.path).await.ok();

    let is_dir = metadata
        .as_ref()
        .map(|metadata| metadata.is_dir())
        .unwrap_or(entry.is_dir);

    Ok(DirEntry {
        name: entry.name,
        path: entry.path.to_string_lossy().into_owned(),
        is_dir,
        size: if is_dir {
            0
        } else {
            metadata.as_ref().map_or(0, |metadata| metadata.len())
        },
        modified: metadata
            .as_ref()
            .and_then(|metadata| metadata.modified().ok())
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
            .map(|duration| duration.as_secs()),
    })
}
