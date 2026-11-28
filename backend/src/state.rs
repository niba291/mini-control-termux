use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Arc,
};

use tokio::sync::Mutex;

use crate::core::services::ServiceRecord;

#[derive(Clone)]
pub struct AppState {
    root: Arc<PathBuf>,
    services: Arc<Mutex<HashMap<String, ServiceRecord>>>,
}

impl AppState {
    pub fn new(root: PathBuf) -> Self {
        Self {
            root: Arc::new(root),
            services: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn services(&self) -> &Arc<Mutex<HashMap<String, ServiceRecord>>> {
        &self.services
    }
}
