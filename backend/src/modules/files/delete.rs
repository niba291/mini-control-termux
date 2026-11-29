use std::path::Path;

use tokio::fs;

use crate::core::error::AppError;

use super::path::{io_error, resolve_parent};

#[derive(Debug)]
pub struct DeleteOutcome {
    pub path: String,
    pub recursive: bool,
}

pub async fn delete(
    root: &Path,
    path: &str,
    recursive: bool,
) -> Result<DeleteOutcome, AppError> {
    let (parent, name) = resolve_parent(root, path).await?;
    let target = parent.join(&name);

    let metadata = fs::symlink_metadata(&target)
        .await
        .map_err(|err| io_error(err, &target))?;

    if metadata.is_dir() {
        if recursive {
            fs::remove_dir_all(&target)
                .await
                .map_err(|err| io_error(err, &target))?;
        } else {
            fs::remove_dir(&target)
                .await
                .map_err(|err| io_error(err, &target))?;
        }
    } else {
        fs::remove_file(&target)
            .await
            .map_err(|err| io_error(err, &target))?;
    }

    Ok(DeleteOutcome {
        path: target.to_string_lossy().into_owned(),
        recursive,
    })
}
