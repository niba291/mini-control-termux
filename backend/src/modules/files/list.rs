use std::{path::Path, time::UNIX_EPOCH};

use tokio::fs;

use crate::core::error::AppError;

use super::path::{io_error, resolve};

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
}

pub async fn list(root: &Path, path: Option<&str>) -> Result<ListOutcome, AppError> {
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
    let mut entries = Vec::new();

    while let Some(entry) = read_dir
        .next_entry()
        .await
        .map_err(|err| io_error(err, &dir))?
    {
        entries.push(describe(entry).await?);
    }

    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    Ok(ListOutcome {
        path: dir.to_string_lossy().into_owned(),
        entries,
    })
}

async fn describe(entry: fs::DirEntry) -> Result<DirEntry, AppError> {
    let path = entry.path();
    let file_type = entry.file_type().await.map_err(|err| io_error(err, &path))?;
    let metadata = entry.metadata().await.ok();

    Ok(DirEntry {
        name: entry.file_name().to_string_lossy().into_owned(),
        path: path.to_string_lossy().into_owned(),
        is_dir: file_type.is_dir(),
        size: if file_type.is_dir() {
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
