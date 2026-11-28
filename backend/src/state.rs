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

    /// Canonical directory the file module is restricted to.
    pub fn root(&self) -> &Path {
        &self.root
    }

    /// Services started through the API, keyed by name.
    pub fn services(&self) -> &Arc<Mutex<HashMap<String, ServiceRecord>>> {
        &self.services
    }
}
