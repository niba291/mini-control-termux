use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Arc,
};

use tokio::sync::Mutex;

use crate::{
    config::Config,
    core::{error::AppError, services::ServiceRecord},
};

#[derive(Clone)]
pub struct AppState {
    config: Arc<Config>,
    services: Arc<Mutex<HashMap<String, ServiceRecord>>>,
}

impl AppState {
    pub fn new(config: Config) -> Self {
        Self {
            config: Arc::new(config),
            services: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn root(&self) -> &Path {
        &self.config.root
    }

    pub fn config(&self) -> &Config {
        &self.config
    }

    pub fn visible_path(&self, path: &Path) -> PathBuf {
        self.config.visible_path(path)
    }

    pub fn resolve_visible_path(&self, path: &str) -> Result<PathBuf, AppError> {
        self.config.resolve_visible_path(path)
    }

    pub fn services(&self) -> &Arc<Mutex<HashMap<String, ServiceRecord>>> {
        &self.services
    }
}
