use std::path::Path;

use tokio::fs;

use crate::core::error::AppError;

use super::path::{entry_exists, io_error, resolve_parent};

#[derive(Debug)]
pub struct MkdirOutcome {
    pub path: String,
}

pub async fn mkdir(root: &Path, path: &str) -> Result<MkdirOutcome, AppError> {
    let (parent, name) = resolve_parent(root, path).await?;
    let destination = parent.join(&name);

    if entry_exists(&destination).await? {
        return Err(AppError::Conflict(format!(
            "path already exists: {}",
            destination.display()
        )));
    }

    fs::create_dir(&destination)
        .await
        .map_err(|err| io_error(err, &destination))?;

    Ok(MkdirOutcome {
        path: destination.to_string_lossy().into_owned(),
    })
}
