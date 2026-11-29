use std::path::{Path, PathBuf};

use tokio::fs;

use crate::core::error::AppError;

pub(super) fn resolve(root: &Path, path: &str) -> PathBuf {
    let path = Path::new(path);
    if path.is_absolute() {
        path.to_path_buf()
    } else {
        root.join(path)
    }
}

pub(super) async fn resolve_parent(
    root: &Path,
    path: &str,
) -> Result<(PathBuf, String), AppError> {
    let requested = resolve(root, path);
    let name = requested
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .filter(|name| !name.is_empty() && name != "." && name != "..")
        .ok_or_else(|| AppError::BadRequest("path must include a file name".to_string()))?;

    let parent = requested
        .parent()
        .ok_or_else(|| AppError::BadRequest("path must include a file name".to_string()))?;
    let parent = fs::canonicalize(parent)
        .await
        .map_err(|err| io_error(err, parent))?;

    if !parent.starts_with(root) {
        return Err(AppError::Forbidden(format!(
            "path outside the allowed root: {}",
            requested.display()
        )));
    }

    Ok((parent, name))
}

pub(super) async fn entry_exists(path: &Path) -> Result<bool, AppError> {
    match fs::symlink_metadata(path).await {
        Ok(_) => Ok(true),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(err) => Err(io_error(err, path)),
    }
}

pub(super) fn io_error(err: std::io::Error, path: &Path) -> AppError {
    match err.kind() {
        std::io::ErrorKind::NotFound => {
            AppError::NotFound(format!("path not found: {}", path.display()))
        }
        std::io::ErrorKind::PermissionDenied => {
            AppError::Forbidden(format!("permission denied: {}", path.display()))
        }
        std::io::ErrorKind::NotADirectory => {
            AppError::BadRequest(format!("not a directory: {}", path.display()))
        }
        std::io::ErrorKind::AlreadyExists => {
            AppError::Conflict(format!("path already exists: {}", path.display()))
        }
        std::io::ErrorKind::InvalidInput => {
            AppError::BadRequest(format!("invalid path: {}", path.display()))
        }
        std::io::ErrorKind::DirectoryNotEmpty => {
            AppError::Conflict(format!("directory not empty: {}", path.display()))
        }
        _ => AppError::Internal(format!("{}: {err}", path.display())),
    }
}
