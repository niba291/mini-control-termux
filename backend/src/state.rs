use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{Arc, Mutex as StdMutex},
};

use tokio::sync::{Mutex, Semaphore};

use crate::{
    config::Config,
    core::{error::AppError, services::ServiceRecord},
    modules::cron::dto::CronTask,
};

pub(crate) type ThumbnailLocks = Arc<StdMutex<HashMap<String, Arc<Mutex<()>>>>>;

#[derive(Clone)]
pub struct AppState {
    config: Arc<Config>,
    services: Arc<Mutex<HashMap<String, ServiceRecord>>>,
    cron: Arc<Mutex<HashMap<String, CronTask>>>,
    thumbnail_semaphore: Arc<Semaphore>,
    thumbnail_locks: ThumbnailLocks,
}

impl AppState {
    pub fn new(config: Config) -> Self {
        let thumbnail_semaphore = Arc::new(Semaphore::new(config.thumb_concurrency));
        Self {
            config: Arc::new(config),
            services: Arc::new(Mutex::new(HashMap::new())),
            cron: Arc::new(Mutex::new(HashMap::new())),
            thumbnail_semaphore,
            thumbnail_locks: Arc::new(StdMutex::new(HashMap::new())),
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

    pub fn cron(&self) -> &Arc<Mutex<HashMap<String, CronTask>>> {
        &self.cron
    }

    pub fn thumbnail_semaphore(&self) -> &Arc<Semaphore> {
        &self.thumbnail_semaphore
    }

    pub fn thumbnail_locks(&self) -> &ThumbnailLocks {
        &self.thumbnail_locks
    }
}
