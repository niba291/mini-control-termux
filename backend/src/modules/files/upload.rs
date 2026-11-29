use std::{
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use bytes::Bytes;
use futures_util::Stream;
use tokio::{
    fs::{self, File},
    io::{AsyncWriteExt, copy},
};
use tokio_util::io::StreamReader;

use crate::core::error::AppError;

use super::path::{io_error, resolve_parent};

#[derive(Debug)]
pub struct UploadOutcome {
    pub path: String,
    pub size: u64,
    pub overwritten: bool,
}

pub async fn upload<S>(
    root: &Path,
    path: &str,
    overwrite: bool,
    body: S,
) -> Result<UploadOutcome, AppError>
where
    S: Stream<Item = Result<Bytes, std::io::Error>> + Send + 'static,
{
    let (parent, name) = resolve_parent(root, path).await?;
    let destination = parent.join(&name);

    let existing = match fs::symlink_metadata(&destination).await {
        Ok(metadata) => Some(metadata),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => None,
        Err(err) => return Err(io_error(err, &destination)),
    };

    if let Some(metadata) = &existing {
        if metadata.is_dir() {
            return Err(AppError::Conflict(format!(
                "path is a directory: {}",
                destination.display()
            )));
        }
        if !overwrite {
            return Err(AppError::Conflict(format!(
                "path already exists: {}",
                destination.display()
            )));
        }
    }

    let overwritten = existing.is_some();
    let temp = temp_path(&parent, &name);

    let result = async {
        let mut file = File::create_new(&temp)
            .await
            .map_err(|err| io_error(err, &temp))?;

        let mut reader = std::pin::pin!(StreamReader::new(body));
        let size = copy(&mut reader, &mut file)
            .await
            .map_err(|err| io_error(err, &temp))?;

        file.flush().await.map_err(|err| io_error(err, &temp))?;
        drop(file);

        fs::rename(&temp, &destination)
            .await
            .map_err(|err| io_error(err, &destination))?;

        Ok::<u64, AppError>(size)
    }
    .await;

    let size = match result {
        Ok(size) => size,
        Err(err) => {
            let _ = fs::remove_file(&temp).await;
            return Err(err);
        }
    };

    Ok(UploadOutcome {
        path: destination.to_string_lossy().into_owned(),
        size,
        overwritten,
    })
}

fn temp_path(parent: &Path, name: &str) -> PathBuf {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);

    parent.join(format!(".{name}.upload-{}-{stamp}", std::process::id()))
}
