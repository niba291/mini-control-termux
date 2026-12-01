use std::{
    env,
    net::SocketAddr,
    path::{Path, PathBuf},
};

use anyhow::{Context, Result};

pub struct Config {
    pub addr: SocketAddr,
    pub root: PathBuf,
    pub root_prefix: Option<PathBuf>,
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
            None => env::var_os("HOME").map(PathBuf::from).unwrap_or_else(|| PathBuf::from(".")),
        };
        let root = std::fs::canonicalize(&root)
            .with_context(|| format!("invalid POCKET_ROOT: {}", root.display()))?;

        let root_prefix = match env::var_os("POCKET_ROOT_PREFIX") {
            Some(value) => Some(PathBuf::from(value)),
            None => None,
        };

        Ok(Self { addr, root, root_prefix })
    }

    // Devuelve el path visible para el usuario final.
    // - Si root_prefix está definido, el path se muestra relativo al prefix
    //   (ej. prefix="/" deja los paths empezando por "/").
    // - Si no, el path es relativo a root (también empezando típicamente por "/").
    // - La validación de seguridad siempre usa root (canonical real), nunca el prefix.
    pub fn visible_path(&self, real_path: &Path) -> PathBuf {
        let root_str = self.root.to_string_lossy().to_string();
        let real_str = real_path.to_string_lossy().to_string();

        // Si el path real no empieza por root, devolverlo tal cual.
        if !real_str.starts_with(&root_str) {
            return real_path.to_path_buf();
        }

        // Quitamos el root del path real.
        let after_root = &real_str[root_str.len()..];

        if let Some(prefix) = &self.root_prefix {
            // Prefix definido: mostramos after_root prefijado con el prefix.
            // Quitamos leading '/' de after_root.
            let relative = after_root.strip_prefix('/').unwrap_or(after_root);
            PathBuf::from(prefix.join(relative))
        } else {
            // Sin prefix: devolver after_root empezando por "/".
            // Si after_root está vacío o es ".", devolvemos "/".
            if after_root.is_empty() || after_root == "." {
                return PathBuf::from("/");
            }
            // Devolvemos "/" + after_root (quitando leading '/' si había).
            let clean = after_root.strip_prefix('/').unwrap_or(after_root);
            PathBuf::from("/").join(clean)
        }
    }
}