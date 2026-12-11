use std::{
    env,
    net::SocketAddr,
    path::{Path, PathBuf},
    time::Duration,
};

use anyhow::{Context, Result, bail};

use crate::core::error::AppError;

pub struct Config {
    pub addr: SocketAddr,
    pub root: PathBuf,
    pub root_prefix: PathBuf,
    pub cache_dir: PathBuf,
    pub thumb_width: u32,
    pub thumb_cache_limit_bytes: u64,
    pub thumb_concurrency: usize,
    pub thumb_timeout: Duration,
    pub thumb_failure_ttl: Duration,
    pub thumb_retry_ttl: Duration,
    pub thumb_tmp_ttl: Duration,
    pub thumb_prune_interval: Duration,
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

        let thumb_width = match env::var("POCKET_THUMB_WIDTH") {
            Ok(value) => {
                let width = value
                    .parse::<u32>()
                    .with_context(|| format!("invalid POCKET_THUMB_WIDTH: {value}"))?;
                if !(64..=1024).contains(&width) {
                    bail!("POCKET_THUMB_WIDTH must be between 64 and 1024");
                }
                width
            }
            Err(_) => 320,
        };

        let thumb_cache_limit_bytes = match env::var("POCKET_THUMB_CACHE_MB") {
            Ok(value) => {
                let megabytes = value
                    .parse::<u64>()
                    .with_context(|| format!("invalid POCKET_THUMB_CACHE_MB: {value}"))?;
                if !(1..=10240).contains(&megabytes) {
                    bail!("POCKET_THUMB_CACHE_MB must be between 1 and 10240");
                }
                megabytes * 1024 * 1024
            }
            Err(_) => 512 * 1024 * 1024,
        };

        let thumb_concurrency = match env::var("POCKET_THUMB_CONCURRENCY") {
            Ok(value) => {
                let concurrency = value
                    .parse::<usize>()
                    .with_context(|| format!("invalid POCKET_THUMB_CONCURRENCY: {value}"))?;
                if !(1..=8).contains(&concurrency) {
                    bail!("POCKET_THUMB_CONCURRENCY must be between 1 and 8");
                }
                concurrency
            }
            Err(_) => 2,
        };

        let thumb_timeout = match env::var("POCKET_THUMB_TIMEOUT_SECS") {
            Ok(value) => {
                let seconds = value
                    .parse::<u64>()
                    .with_context(|| format!("invalid POCKET_THUMB_TIMEOUT_SECS: {value}"))?;
                if !(1..=120).contains(&seconds) {
                    bail!("POCKET_THUMB_TIMEOUT_SECS must be between 1 and 120");
                }
                Duration::from_secs(seconds)
            }
            Err(_) => Duration::from_secs(15),
        };

        let thumb_failure_ttl =
            env_duration("POCKET_THUMB_FAILURE_TTL_SECS", 3600, 1, 604800)?;
        let thumb_retry_ttl = env_duration("POCKET_THUMB_RETRY_TTL_SECS", 60, 1, 3600)?;
        let thumb_tmp_ttl = env_duration("POCKET_THUMB_TMP_TTL_SECS", 300, 1, 86400)?;
        let thumb_prune_interval =
            env_duration("POCKET_THUMB_PRUNE_INTERVAL_SECS", 600, 1, 86400)?;

        Ok(Self {
            addr,
            root,
            root_prefix,
            cache_dir,
            thumb_width,
            thumb_cache_limit_bytes,
            thumb_concurrency,
            thumb_timeout,
            thumb_failure_ttl,
            thumb_retry_ttl,
            thumb_tmp_ttl,
            thumb_prune_interval,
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

fn env_duration(name: &str, default_secs: u64, min: u64, max: u64) -> Result<Duration> {
    match env::var(name) {
        Ok(value) => {
            let seconds = value
                .parse::<u64>()
                .with_context(|| format!("invalid {name}: {value}"))?;
            if !(min..=max).contains(&seconds) {
                bail!("{name} must be between {min} and {max}");
            }
            Ok(Duration::from_secs(seconds))
        }
        Err(_) => Ok(Duration::from_secs(default_secs)),
    }
}
