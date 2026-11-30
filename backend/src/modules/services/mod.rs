use std::{collections::HashMap, sync::Arc};

use tokio::sync::Mutex;

use crate::core::services::ServiceRecord;

pub mod routes;

mod dto;
mod lifecycle;
mod logs;
mod stream;

pub(super) type ServiceMap = Arc<Mutex<HashMap<String, ServiceRecord>>>;
