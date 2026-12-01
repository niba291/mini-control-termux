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

        Ok(Self {
            addr,
            root,
            root_prefix,
        })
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

#[cfg(test)]
mod tests {
    use super::Config;
    use std::{net::SocketAddr, path::PathBuf};

    fn config() -> Config {
        Config {
            addr: "127.0.0.1:8080".parse::<SocketAddr>().unwrap(),
            root: PathBuf::from("/data/data/com.termux/files/home"),
            root_prefix: PathBuf::from("/"),
        }
    }

    #[test]
    fn maps_physical_home_to_visible_root() {
        let config = config();

        assert_eq!(
            config.visible_path(PathBuf::from("/data/data/com.termux/files/home").as_path()),
            PathBuf::from("/")
        );
        assert_eq!(
            config.visible_path(
                PathBuf::from("/data/data/com.termux/files/home/Documents/note.txt").as_path()
            ),
            PathBuf::from("/Documents/note.txt")
        );
    }

    #[test]
    fn maps_visible_root_to_physical_home() {
        let config = config();

        assert_eq!(
            config.resolve_visible_path("/").unwrap(),
            PathBuf::from("/data/data/com.termux/files/home")
        );
        assert_eq!(
            config.resolve_visible_path("/Documents/note.txt").unwrap(),
            PathBuf::from("/data/data/com.termux/files/home/Documents/note.txt")
        );
    }

    #[test]
    fn rejects_paths_outside_visible_prefix() {
        let mut config = config();
        config.root_prefix = PathBuf::from("/files");

        assert!(config.resolve_visible_path("/etc/passwd").is_err());
        assert_eq!(
            config
                .resolve_visible_path("/files/Documents/note.txt")
                .unwrap(),
            PathBuf::from("/data/data/com.termux/files/home/Documents/note.txt")
        );
    }
}