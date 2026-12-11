use std::{
    cmp::Ordering,
    fs::Metadata,
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

use tokio::fs;

use crate::core::error::AppError;

use super::{
    path::{io_error, resolve},
    thumbnail::ThumbnailKind,
};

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

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SortKey {
    Name,
    Size,
    Date,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SortDir {
    Asc,
    Desc,
}

impl SortKey {
    fn default_dir(self) -> SortDir {
        match self {
            SortKey::Name => SortDir::Asc,
            SortKey::Size | SortKey::Date => SortDir::Desc,
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct Sort {
    pub key: SortKey,
    pub dir: SortDir,
}

impl Sort {
    pub fn new(key: Option<&str>, order: Option<&str>) -> Result<Self, AppError> {
        let key = match key.map(str::to_ascii_lowercase).as_deref() {
            None | Some("name") => SortKey::Name,
            Some("size") => SortKey::Size,
            Some("date") | Some("modified") | Some("mtime") => SortKey::Date,
            Some(other) => {
                return Err(AppError::BadRequest(format!(
                    "invalid `sort` value: {other} (expected name, size or date)"
                )))
            }
        };

        let dir = match order.map(str::to_ascii_lowercase).as_deref() {
            Some("asc") => SortDir::Asc,
            Some("desc") => SortDir::Desc,
            None => key.default_dir(),
            Some(other) => {
                return Err(AppError::BadRequest(format!(
                    "invalid `order` value: {other} (expected asc or desc)"
                )))
            }
        };

        Ok(Self { key, dir })
    }
}

#[derive(Debug)]
pub struct DirEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub modified: Option<u64>,
    pub thumbnail_type: Option<String>,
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
    name_lower: String,
    path: PathBuf,
    is_dir: bool,
    metadata: Option<Metadata>,
}

impl PendingEntry {
    fn size(&self) -> u64 {
        match &self.metadata {
            Some(metadata) if metadata.is_dir() => 0,
            Some(metadata) => metadata.len(),
            None => 0,
        }
    }

    fn modified(&self) -> u64 {
        self.metadata
            .as_ref()
            .and_then(|metadata| metadata.modified().ok())
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
            .map(|duration| duration.as_secs())
            .unwrap_or(0)
    }
}

pub async fn list(
    root: &Path,
    path: Option<&str>,
    pagination: Pagination,
    sort: Sort,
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
        let name = entry.file_name().to_string_lossy().into_owned();

        pending.push(PendingEntry {
            name_lower: name.to_lowercase(),
            name,
            path: entry.path(),
            is_dir: file_type.is_dir(),
            metadata: None,
        });
    }

    if sort.key != SortKey::Name {
        for entry in &mut pending {
            let metadata = fs::symlink_metadata(&entry.path).await.ok();
            entry.metadata = metadata;
        }
    }

    pending.sort_by(|a, b| compare(a, b, sort));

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

fn compare(a: &PendingEntry, b: &PendingEntry, sort: Sort) -> Ordering {
    let by_kind = b.is_dir.cmp(&a.is_dir);
    if by_kind != Ordering::Equal {
        return by_kind;
    }

    let by_key = match sort.key {
        SortKey::Name => a.name_lower.cmp(&b.name_lower),
        SortKey::Size => a.size().cmp(&b.size()),
        SortKey::Date => a.modified().cmp(&b.modified()),
    };

    let by_key = match sort.dir {
        SortDir::Asc => by_key,
        SortDir::Desc => by_key.reverse(),
    };

    by_key.then_with(|| a.name_lower.cmp(&b.name_lower))
}

async fn describe(entry: PendingEntry) -> Result<DirEntry, AppError> {
    let metadata = match entry.metadata {
        Some(metadata) => Some(metadata),
        None => fs::symlink_metadata(&entry.path).await.ok(),
    };

    let is_dir = metadata
        .as_ref()
        .map(|metadata| metadata.is_dir())
        .unwrap_or(entry.is_dir);

    let thumbnail_type = if is_dir {
        None
    } else {
        ThumbnailKind::from_extension(entry.path.extension().and_then(|ext| ext.to_str()))
            .map(|kind| kind.as_str().to_string())
    };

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
        thumbnail_type,
    })
}
