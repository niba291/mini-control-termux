use std::path::Path;

use tokio::fs;

use crate::core::error::AppError;

use super::path::{entry_exists, io_error, resolve_parent};

#[derive(Debug)]
pub struct RenameOutcome {
    pub from: String,
    pub to: String,
}

pub async fn rename(root: &Path, from: &str, to: &str) -> Result<RenameOutcome, AppError> {
    let (source_parent, source_name) = resolve_parent(root, from).await?;
    let (dest_parent, dest_name) = resolve_parent(root, to).await?;

    let source = source_parent.join(&source_name);
    let destination = dest_parent.join(&dest_name);

    fs::symlink_metadata(&source)
        .await
        .map_err(|err| io_error(err, &source))?;

    if entry_exists(&destination).await? {
        return Err(AppError::Conflict(format!(
            "path already exists: {}",
            destination.display()
        )));
    }

    fs::rename(&source, &destination)
        .await
        .map_err(|err| io_error(err, &source))?;

    Ok(RenameOutcome {
        from: source.to_string_lossy().into_owned(),
        to: destination.to_string_lossy().into_owned(),
    })
}
