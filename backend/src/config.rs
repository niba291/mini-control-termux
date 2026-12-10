use std::{
    env,
    net::SocketAddr,
    path::{Path, PathBuf},
};

use anyhow::{Context, Result, bail};

use crate::core::error::AppError;

pub struct Config {
    pub addr: SocketAddr,
    pub root: PathBuf,
    pub root_prefix: PathBuf,
    pub cache_dir: PathBuf,
}

impl Config {
    pub fn from_env() -> Result<Self> {
        let host = env::var("POCKET_HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
        let port = match env::var("POCKET_PORT") {
            Ok(value) => value
                .parse::<u16>()
                .with_context(|| format!("invalid POCKET_PORT: {value}"))?,
            Err(_) => 8080,
        };

        let addr = format!("{host}:{port}")
            .parse()
            .with_context(|| format!("invalid bind address: {host}:{port}"))?;

        let root = match env::var_os("POCKET_ROOT") {
            Some(value) => PathBuf::from(value),
            None => env::var_os("HOME")
                .map(PathBuf::from)
                .unwrap_or_else(|| PathBuf::from(".")),
        };
        let root = std::fs::canonicalize(&root)
            .with_context(|| format!("invalid POCKET_ROOT: {}", root.display()))?;

        let root_prefix = env::var_os("POCKET_ROOT_PREFIX")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("/"));
        if !root_prefix.is_absolute() {
            bail!("POCKET_ROOT_PREFIX must be an absolute path");
        }

        let cache_dir = env::var_os("POCKET_CACHE_DIR")
            .filter(|value| !value.is_empty())
            .map(PathBuf::from)
            .or_else(|| {
                env::var_os("HOME")
                    .filter(|value| !value.is_empty())
                    .map(PathBuf::from)
                    .map(|home| home.join(".cache/mini-control-termux"))
            })
            .unwrap_or_else(|| env::temp_dir().join("mini-control-termux"));
        let cache_dir = if cache_dir.is_absolute() {
            cache_dir
        } else {
            env::current_dir()
                .context("failed to resolve current directory")?
                .join(cache_dir)
        };

        let thumbnails_dir = cache_dir.join("thumbnails");
        std::fs::create_dir_all(&thumbnails_dir).with_context(|| {
            format!(
                "failed to create thumbnail cache directory: {}",
                thumbnails_dir.display()
            )
        })?;
        tracing::info!(
            cache_dir = %cache_dir.display(),
            thumbnails_dir = %thumbnails_dir.display(),
            "thumbnail cache ready"
        );

        Ok(Self {
            addr,
            root,
            root_prefix,
            cache_dir,
        })
    }

    pub fn cache_dir(&self) -> &Path {
        &self.cache_dir
    }

    pub fn visible_path(&self, real_path: &Path) -> PathBuf {
        let Ok(relative) = real_path.strip_prefix(&self.root) else {
            return real_path.to_path_buf();
        };

        self.root_prefix.join(relative)
    }

    pub fn resolve_visible_path(&self, visible_path: &str) -> Result<PathBuf, AppError> {
        if visible_path.is_empty() {
            return Ok(self.root.clone());
        }

        let path = Path::new(visible_path);
        if !path.is_absolute() {
            return Ok(self.root.join(path));
        }

        if path.starts_with(&self.root) {
            return Ok(path.to_path_buf());
        }

        let relative = path.strip_prefix(&self.root_prefix).map_err(|_| {
            AppError::BadRequest(format!(
                "path is outside the visible root: {}",
                path.display()
            ))
        })?;

        Ok(self.root.join(relative))
    }
}
