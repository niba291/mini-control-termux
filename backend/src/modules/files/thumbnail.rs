use std::{
    fmt::Write as _,
    path::Path,
    sync::Arc,
    time::Duration,
};

use axum::{
    body::Body,
    http::{HeaderValue, StatusCode, header},
    response::Response,
};
use tokio::process::Command;
use tokio::sync::{Mutex, OwnedMutexGuard};
use tokio_util::io::ReaderStream;
use tracing::{debug, info, warn};

use sha2::{Digest, Sha256};

use crate::config::Config;
use crate::core::error::AppError;
use crate::state::{AppState, ThumbnailLocks};

use super::path::io_error;

const THUMBNAIL_CACHE_DIR: &str = "thumbnails";
const THUMBNAIL_CACHE_CONTROL: &str = "public, max-age=86400";
const THUMBNAIL_CLEANUP_MIN_AGE: Duration = Duration::from_secs(60);

const VIDEO_EXTENSIONS: &[&str] = &["mp4", "webm", "mkv", "mov", "avi", "m4v", "ogv"];
const IMAGE_EXTENSIONS: &[&str] = &["jpg", "jpeg", "png", "webp", "gif", "bmp", "tiff"];
const PDF_EXTENSIONS: &[&str] = &["pdf"];

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum ThumbnailKind {
    Video,
    Image,
    Pdf,
}

impl ThumbnailKind {
    pub(super) fn from_extension(extension: Option<&str>) -> Option<Self> {
        let extension = extension?;
        let matches = |candidates: &[&str]| {
            candidates
                .iter()
                .any(|candidate| candidate.eq_ignore_ascii_case(extension))
        };

        if matches(VIDEO_EXTENSIONS) {
            Some(Self::Video)
        } else if matches(IMAGE_EXTENSIONS) {
            Some(Self::Image)
        } else if matches(PDF_EXTENSIONS) {
            Some(Self::Pdf)
        } else {
            None
        }
    }

    pub(super) fn as_str(self) -> &'static str {
        match self {
            Self::Video => "video",
            Self::Image => "image",
            Self::Pdf => "pdf",
        }
    }
}

pub(super) struct Thumbnail {
    pub(super) path: std::path::PathBuf,
    pub(super) etag: String,
}

pub(super) fn cache_dir(config: &Config) -> std::path::PathBuf {
    config.cache_dir().join(THUMBNAIL_CACHE_DIR)
}

#[derive(Clone, Copy)]
struct CachePolicy {
    limit_bytes: u64,
    failure_ttl: Duration,
    retry_ttl: Duration,
    tmp_ttl: Duration,
}

impl CachePolicy {
    fn from_config(config: &Config) -> Self {
        Self {
            limit_bytes: config.thumb_cache_limit_bytes,
            failure_ttl: config.thumb_failure_ttl,
            retry_ttl: config.thumb_retry_ttl,
            tmp_ttl: config.thumb_tmp_ttl,
        }
    }
}

fn hash_key(input: &str) -> String {
    let digest = Sha256::digest(input.as_bytes());
    let bytes: &[u8] = digest.as_ref();
    let mut hex = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        let _ = write!(hex, "{byte:02x}");
    }
    hex
}

fn cache_key(real: &Path, metadata: &std::fs::Metadata, width: u32) -> String {
    let modified = metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::SystemTime::UNIX_EPOCH).ok());
    let mtime_secs = modified.as_ref().map(|value| value.as_secs()).unwrap_or(0);
    let mtime_nanos = modified.as_ref().map(|value| value.subsec_nanos()).unwrap_or(0);
    let key_input = format!(
        "{}|{}|{}|{}|{}",
        real.to_string_lossy(),
        mtime_secs,
        mtime_nanos,
        metadata.len(),
        width
    );
    hash_key(&key_input)
}

fn accepts(kind: ThumbnailKind, extension: Option<&str>) -> bool {
    ThumbnailKind::from_extension(extension).is_some_and(|value| value == kind)
}

enum GenerationError {
    Timeout,
    Transient(String),
    NoOutput,
    Failure(String),
}

impl GenerationError {
    fn is_transient(&self) -> bool {
        matches!(self, Self::Timeout | Self::Transient(_))
    }

    fn message(&self) -> String {
        match self {
            Self::Timeout => "thumbnail generation timed out".to_string(),
            Self::Transient(message) => message.clone(),
            Self::NoOutput => "thumbnail generation produced no output".to_string(),
            Self::Failure(message) => message.clone(),
        }
    }
}

impl From<GenerationError> for AppError {
    fn from(err: GenerationError) -> Self {
        AppError::Unavailable(err.message())
    }
}

async fn run(
    kind: ThumbnailKind,
    real: &Path,
    output: &Path,
    seek: Option<&str>,
    width: u32,
    timeout: Duration,
) -> Result<(), GenerationError> {
    let result = match kind {
        ThumbnailKind::Pdf => {
            tokio::time::timeout(
                timeout,
                Command::new("pdftoppm")
                    .args(["-jpeg", "-singlefile", "-f", "1", "-l", "1", "-scale-to"])
                    .arg(width.to_string())
                    .arg(real)
                    .arg(output)
                    .kill_on_drop(true)
                    .stdout(std::process::Stdio::null())
                    .output(),
            )
            .await
        }
        ThumbnailKind::Video | ThumbnailKind::Image => {
            let mut command = Command::new("ffmpeg");
            command.args(["-y", "-loglevel", "error"]);
            if let Some(seek) = seek {
                command.args(["-ss", seek]);
            }
            command.arg("-i").arg(real);
            let scale = format!("scale=min(iw\\,{width}):-2");
            command.args(["-an", "-frames:v", "1", "-vf"]);
            command.arg(&scale);
            command.args(["-q:v", "5", "-threads", "1", "-update", "1", "-f", "image2"]);
            command.arg(output);
            command.kill_on_drop(true);
            command.stdout(std::process::Stdio::null());
            tokio::time::timeout(timeout, command.output()).await
        }
    };

    let output_result = result.map_err(|_| GenerationError::Timeout)?;
    let output = output_result.map_err(|err| {
        warn!(error = %err, "thumbnail command failed to start");
        GenerationError::Transient("thumbnail generation temporarily unavailable".to_string())
    })?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let lines: Vec<&str> = stderr
            .lines()
            .map(str::trim)
            .filter(|line| !line.is_empty())
            .collect();
        let detail = lines[lines.len().saturating_sub(4)..].join(" | ");
        return Err(GenerationError::Failure(format!(
            "thumbnail generation failed: {detail}"
        )));
    }

    Ok(())
}

async fn verify(output: &Path) -> Result<(), GenerationError> {
    let metadata = tokio::fs::metadata(output)
        .await
        .map_err(|_| GenerationError::NoOutput)?;
    if metadata.len() == 0 {
        return Err(GenerationError::NoOutput);
    }

    Ok(())
}

async fn render(
    kind: ThumbnailKind,
    real: &Path,
    output: &Path,
    seek: Option<&str>,
    width: u32,
    timeout: Duration,
) -> Result<(), GenerationError> {
    run(kind, real, output, seek, width, timeout).await?;
    verify(output).await
}

pub(super) async fn generate(
    state: &AppState,
    kind: ThumbnailKind,
    real: &Path,
) -> Result<Thumbnail, AppError> {
    let requested = real;
    let real = tokio::fs::canonicalize(requested)
        .await
        .map_err(|err| io_error(err, requested))?;

    if !real.starts_with(state.root()) {
        return Err(AppError::Forbidden(format!(
            "path outside the allowed root: {}",
            requested.display()
        )));
    }

    let metadata = tokio::fs::metadata(&real)
        .await
        .map_err(|err| io_error(err, &real))?;
    if metadata.is_dir() {
        return Err(AppError::NotFound(format!("not a file: {}", real.display())));
    }

    if !accepts(kind, real.extension().and_then(|ext| ext.to_str())) {
        return Err(AppError::NotFound(format!(
            "unsupported extension for {}: {}",
            kind.as_str(),
            real.display()
        )));
    }

    let key = cache_key(&real, &metadata, state.config().thumb_width);
    let dir = cache_dir(state.config());

    let lock = {
        let mut locks = state
            .thumbnail_locks()
            .lock()
            .unwrap_or_else(|err| err.into_inner());
        locks
            .entry(key.clone())
            .or_insert_with(|| Arc::new(Mutex::new(())))
            .clone()
    };

    let mut in_flight = InFlight {
        locks: state.thumbnail_locks().clone(),
        key: key.clone(),
        guard: None,
    };
    in_flight.guard = Some(lock.lock_owned().await);

    render_cached(state, kind, &real, &key, &dir).await
}

struct InFlight {
    locks: ThumbnailLocks,
    key: String,
    guard: Option<OwnedMutexGuard<()>>,
}

impl Drop for InFlight {
    fn drop(&mut self) {
        drop(self.guard.take());
        let mut locks = self
            .locks
            .lock()
            .unwrap_or_else(|err| err.into_inner());
        if locks
            .get(&self.key)
            .is_some_and(|entry| Arc::strong_count(entry) == 1)
        {
            locks.remove(&self.key);
        }
    }
}

struct CachePaths<'a> {
    cache: &'a Path,
    fail: &'a Path,
    retry: &'a Path,
}

async fn render_cached(
    state: &AppState,
    kind: ThumbnailKind,
    real: &Path,
    key: &str,
    dir: &Path,
) -> Result<Thumbnail, AppError> {
    let cache_file = dir.join(format!("{key}.jpg"));
    let fail_file = dir.join(format!("{key}.fail"));
    let retry_file = dir.join(format!("{key}.retry"));

    if tokio::fs::metadata(&cache_file).await.is_ok() {
        debug!(kind = kind.as_str(), "thumbnail cache hit");
        return Ok(thumbnail_result(&cache_file, key));
    }

    if let Some(message) =
        marker_message(&fail_file, state.config().thumb_failure_ttl).await
    {
        return Err(AppError::Unavailable(message));
    }

    if let Some(message) =
        marker_message(&retry_file, state.config().thumb_retry_ttl).await
    {
        return Err(AppError::Unavailable(message));
    }

    let started = std::time::Instant::now();
    let paths = CachePaths {
        cache: &cache_file,
        fail: &fail_file,
        retry: &retry_file,
    };
    let result = render_miss(state, kind, real, key, dir, paths).await;
    let outcome = if result.is_ok() { "ok" } else { "error" };
    info!(
        kind = kind.as_str(),
        duration_ms = started.elapsed().as_millis() as u64,
        result = outcome,
        "thumbnail cache miss"
    );
    result
}

async fn render_miss(
    state: &AppState,
    kind: ThumbnailKind,
    real: &Path,
    key: &str,
    dir: &Path,
    paths: CachePaths<'_>,
) -> Result<Thumbnail, AppError> {
    let width = state.config().thumb_width;
    let timeout = state.config().thumb_timeout;

    let _permit = state
        .thumbnail_semaphore()
        .acquire()
        .await
        .map_err(|_| AppError::Unavailable("thumbnail semaphore unavailable".to_string()))?;

    let pdf_prefix = dir.join(format!("{key}.tmp"));
    let tmp_file = match kind {
        ThumbnailKind::Pdf => dir.join(format!("{key}.tmp.jpg")),
        ThumbnailKind::Video | ThumbnailKind::Image => dir.join(format!("{key}.jpg.tmp")),
    };

    let result = match kind {
        ThumbnailKind::Pdf => {
            match run(kind, real, &pdf_prefix, None, width, timeout).await {
                Ok(()) => verify(&tmp_file).await,
                Err(err) => Err(err),
            }
        }
        ThumbnailKind::Video => {
            match render(kind, real, &tmp_file, Some("0.1"), width, timeout).await {
                Ok(()) => Ok(()),
                Err(GenerationError::NoOutput) => {
                    let _ = tokio::fs::remove_file(&tmp_file).await;
                    render(kind, real, &tmp_file, Some("0"), width, timeout).await
                }
                Err(err) => Err(err),
            }
        }
        ThumbnailKind::Image => render(kind, real, &tmp_file, None, width, timeout).await,
    };

    if let Err(err) = result {
        let _ = tokio::fs::remove_file(&tmp_file).await;
        record_failure(paths.fail, paths.retry, &err).await;
        return Err(err.into());
    }

    if let Err(err) = tokio::fs::rename(&tmp_file, paths.cache).await {
        let _ = tokio::fs::remove_file(&tmp_file).await;
        return Err(io_error(err, paths.cache));
    }

    let _ = tokio::fs::remove_file(paths.fail).await;
    let _ = tokio::fs::remove_file(paths.retry).await;

    Ok(thumbnail_result(paths.cache, key))
}

fn thumbnail_result(path: &Path, key: &str) -> Thumbnail {
    Thumbnail {
        path: path.to_path_buf(),
        etag: format!("\"{key}\""),
    }
}

async fn marker_message(path: &Path, ttl: Duration) -> Option<String> {
    let metadata = tokio::fs::metadata(path).await.ok()?;
    let age = metadata.modified().ok()?.elapsed().ok()?;
    if age > ttl {
        let _ = tokio::fs::remove_file(path).await;
        return None;
    }

    let message = tokio::fs::read_to_string(path).await.unwrap_or_default();
    Some(if message.trim().is_empty() {
        "thumbnail generation failed recently".to_string()
    } else {
        message
    })
}

async fn record_failure(fail_file: &Path, retry_file: &Path, err: &GenerationError) {
    let message = err.message();
    if err.is_transient() {
        let _ = tokio::fs::write(retry_file, message).await;
    } else {
        let _ = tokio::fs::write(fail_file, message).await;
    }
}

async fn prune_cache(dir: &Path, policy: CachePolicy) -> Result<(), AppError> {
    let mut entries = tokio::fs::read_dir(dir).await.map_err(|err| io_error(err, dir))?;
    let mut files: Vec<(std::time::SystemTime, u64, std::path::PathBuf)> = Vec::new();
    let mut total = 0u64;
    let now = std::time::SystemTime::now();

    while let Ok(Some(entry)) = entries.next_entry().await {
        let metadata = match entry.metadata().await {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };
        if !metadata.is_file() {
            continue;
        }
        let path = entry.path();
        let modified = metadata
            .modified()
            .unwrap_or(std::time::SystemTime::UNIX_EPOCH);
        let name = entry.file_name();
        let name = name.to_string_lossy();
        let marker_ttl = if name.ends_with(".fail") {
            Some(policy.failure_ttl)
        } else if name.ends_with(".retry") {
            Some(policy.retry_ttl)
        } else if name.ends_with(".tmp") || name.ends_with(".tmp.jpg") {
            Some(policy.tmp_ttl)
        } else {
            None
        };
        if marker_ttl.is_some_and(|ttl| now.duration_since(modified).unwrap_or_default() > ttl) {
            let _ = tokio::fs::remove_file(&path).await;
            continue;
        }
        let size = metadata.len();
        total += size;
        files.push((modified, size, path));
    }

    if total <= policy.limit_bytes {
        return Ok(());
    }

    files.sort_by_key(|file| file.0);
    for (modified, size, path) in files {
        if total <= policy.limit_bytes {
            break;
        }
        if now.duration_since(modified).unwrap_or_default() < THUMBNAIL_CLEANUP_MIN_AGE {
            continue;
        }
        if tokio::fs::remove_file(&path).await.is_ok() {
            total = total.saturating_sub(size);
        }
    }

    Ok(())
}

pub(super) fn spawn_pruner(state: AppState) {
    drop(tokio::spawn(async move {
        loop {
            let dir = cache_dir(state.config());
            let policy = CachePolicy::from_config(state.config());
            let interval = state.config().thumb_prune_interval;
            let _ = prune_cache(&dir, policy).await;
            tokio::time::sleep(interval).await;
        }
    }));
}

fn if_none_match_matches(value: &str, etag: &str) -> bool {
    let etag = etag.strip_prefix("W/").unwrap_or(etag);
    value.split(',').map(str::trim).any(|candidate| {
        if candidate == "*" {
            return true;
        }
        candidate.strip_prefix("W/").unwrap_or(candidate) == etag
    })
}

pub(super) async fn response(
    thumbnail: &Thumbnail,
    if_none_match: Option<&str>,
) -> Result<Response, AppError> {
    let etag = thumbnail.etag.as_str();
    let cache_control = HeaderValue::from_str(THUMBNAIL_CACHE_CONTROL)
        .map_err(|_| AppError::Internal("invalid cache control header".to_string()))?;

    if if_none_match.is_some_and(|value| if_none_match_matches(value, etag)) {
        let response = Response::builder()
            .status(StatusCode::NOT_MODIFIED)
            .header(header::ETAG, etag)
            .header(header::CACHE_CONTROL, &cache_control)
            .header(
                header::X_CONTENT_TYPE_OPTIONS,
                HeaderValue::from_static("nosniff"),
            )
            .body(Body::empty())
            .map_err(|err| AppError::Internal(format!("failed to build response: {err}")))?;
        return Ok(response);
    }

    let file = tokio::fs::File::open(&thumbnail.path)
        .await
        .map_err(|err| io_error(err, &thumbnail.path))?;
    let content_length = file
        .metadata()
        .await
        .map_err(|err| io_error(err, &thumbnail.path))?
        .len();
    let body = Body::from_stream(ReaderStream::new(file));
    let content_length = HeaderValue::from_str(&content_length.to_string())
        .map_err(|_| AppError::Internal("invalid content length header".to_string()))?;

    let response = Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, HeaderValue::from_static("image/jpeg"))
        .header(header::CONTENT_LENGTH, content_length)
        .header(header::CACHE_CONTROL, cache_control)
        .header(header::ETAG, etag)
        .header(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        )
        .body(body)
        .map_err(|err| AppError::Internal(format!("failed to build response: {err}")))?;

    Ok(response)
}

#[cfg(test)]
mod tests {
    use std::{
        path::{Path, PathBuf},
        sync::atomic::{AtomicU64, Ordering},
        time::Duration,
    };

    use axum::{
        Router,
        body::{Body, to_bytes},
        http::{Request, StatusCode, header},
    };
    use tower::ServiceExt;

    use crate::{config::Config, state::AppState};

    use super::{ThumbnailKind, cache_dir, cache_key, if_none_match_matches};

    static NEXT_DIR: AtomicU64 = AtomicU64::new(0);

    struct TestEnv {
        dir: PathBuf,
        root: PathBuf,
        state: AppState,
    }

    impl TestEnv {
        fn new(width: u32) -> Self {
            let dir = std::env::temp_dir().join(format!(
                "pocket-thumb-test-{}-{}",
                std::process::id(),
                NEXT_DIR.fetch_add(1, Ordering::Relaxed)
            ));
            let root = dir.join("root");
            let cache = dir.join("cache");
            std::fs::create_dir_all(&root).unwrap();
            std::fs::create_dir_all(cache.join("thumbnails")).unwrap();
            let state = AppState::new(Config {
                addr: "127.0.0.1:0".parse().unwrap(),
                root: root.clone(),
                root_prefix: PathBuf::from("/"),
                cache_dir: cache,
                thumb_width: width,
                thumb_cache_limit_bytes: 64 * 1024 * 1024,
                thumb_concurrency: 1,
                thumb_timeout: Duration::from_secs(5),
                thumb_failure_ttl: Duration::from_secs(3600),
                thumb_retry_ttl: Duration::from_secs(60),
                thumb_tmp_ttl: Duration::from_secs(300),
                thumb_prune_interval: Duration::from_secs(600),
            });
            Self { dir, root, state }
        }

        fn file(&self, name: &str, bytes: &[u8]) -> PathBuf {
            let path = self.root.join(name);
            std::fs::write(&path, bytes).unwrap();
            path
        }

        fn key(&self, path: &Path) -> String {
            let metadata = std::fs::metadata(path).unwrap();
            cache_key(path, &metadata, self.state.config().thumb_width)
        }

        fn cache_file(&self, key: &str, extension: &str) -> PathBuf {
            cache_dir(self.state.config()).join(format!("{key}.{extension}"))
        }
    }

    impl Drop for TestEnv {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.dir);
        }
    }

    fn app(state: &AppState) -> Router {
        crate::modules::files::routes::router().with_state(state.clone())
    }

    fn request(kind: &str, path: &Path, if_none_match: Option<&str>) -> Request<Body> {
        let mut builder = Request::builder().uri(format!(
            "/thumbnail/{kind}?path={}",
            path.to_string_lossy()
        ));
        if let Some(value) = if_none_match {
            builder = builder.header(header::IF_NONE_MATCH, value);
        }
        builder.body(Body::empty()).unwrap()
    }

    #[test]
    fn from_extension_is_case_insensitive() {
        assert!(matches!(
            ThumbnailKind::from_extension(Some("MP4")),
            Some(ThumbnailKind::Video)
        ));
        assert!(matches!(
            ThumbnailKind::from_extension(Some("JpEg")),
            Some(ThumbnailKind::Image)
        ));
        assert!(matches!(
            ThumbnailKind::from_extension(Some("PDF")),
            Some(ThumbnailKind::Pdf)
        ));
        assert!(ThumbnailKind::from_extension(Some("txt")).is_none());
        assert!(ThumbnailKind::from_extension(None).is_none());
    }

    #[test]
    fn if_none_match_accepts_lists_weak_tags_and_star() {
        assert!(if_none_match_matches("\"abc\"", "\"abc\""));
        assert!(if_none_match_matches("W/\"abc\"", "\"abc\""));
        assert!(if_none_match_matches("\"other\", \"abc\"", "\"abc\""));
        assert!(if_none_match_matches("*", "\"abc\""));
        assert!(!if_none_match_matches("\"other\"", "\"abc\""));
        assert!(!if_none_match_matches("\"abcd\"", "\"abc\""));
    }

    #[test]
    fn cache_policy_reads_config_ttls() {
        let env = TestEnv::new(320);
        let policy = super::CachePolicy::from_config(env.state.config());
        assert_eq!(policy.failure_ttl, Duration::from_secs(3600));
        assert_eq!(policy.retry_ttl, Duration::from_secs(60));
        assert_eq!(policy.tmp_ttl, Duration::from_secs(300));
        assert_eq!(policy.limit_bytes, 64 * 1024 * 1024);
    }

    #[tokio::test]
    async fn http_serves_cached_thumbnail_with_headers() {
        let env = TestEnv::new(320);
        let source = env.file("photo.png", b"original");
        let key = env.key(&source);
        std::fs::write(env.cache_file(&key, "jpg"), b"jpeg-body").unwrap();

        let response = app(&env.state)
            .oneshot(request("image", &source, None))
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(
            response.headers().get(header::CONTENT_TYPE).unwrap(),
            "image/jpeg"
        );
        assert_eq!(
            response.headers().get(header::CONTENT_LENGTH).unwrap(),
            "9"
        );
        assert_eq!(
            response.headers().get(header::ETAG).unwrap(),
            format!("\"{key}\"").as_str()
        );
        assert_eq!(
            response.headers().get(header::CACHE_CONTROL).unwrap(),
            "public, max-age=86400"
        );
        assert_eq!(
            response.headers().get(header::X_CONTENT_TYPE_OPTIONS).unwrap(),
            "nosniff"
        );
        let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        assert_eq!(body.as_ref(), b"jpeg-body".as_slice());
    }

    #[tokio::test]
    async fn http_returns_304_for_weak_list_and_star_etags() {
        let env = TestEnv::new(320);
        let source = env.file("photo.png", b"original");
        let key = env.key(&source);
        std::fs::write(env.cache_file(&key, "jpg"), b"body").unwrap();
        let etag = format!("\"{key}\"");

        for value in [
            etag.clone(),
            format!("W/{etag}"),
            format!("\"other\", {etag}"),
            "*".to_string(),
        ] {
            let response = app(&env.state)
                .oneshot(request("image", &source, Some(&value)))
                .await
                .unwrap();
            assert_eq!(response.status(), StatusCode::NOT_MODIFIED, "{value}");
            assert_eq!(
                response.headers().get(header::ETAG).unwrap(),
                etag.as_str()
            );
            assert_eq!(
                response.headers().get(header::CACHE_CONTROL).unwrap(),
                "public, max-age=86400"
            );
            let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
            assert!(body.is_empty());
        }
    }

    #[tokio::test]
    async fn http_returns_404_for_unsupported_extension() {
        let env = TestEnv::new(320);
        let source = env.file("note.txt", b"hello");
        let response = app(&env.state)
            .oneshot(request("image", &source, None))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn http_returns_403_for_symlink_outside_root() {
        use std::os::unix::fs::symlink;

        let env = TestEnv::new(320);
        let outside = env.dir.join("outside.png");
        std::fs::write(&outside, b"outside").unwrap();
        let link = env.root.join("escape.png");
        symlink(&outside, &link).unwrap();

        let response = app(&env.state)
            .oneshot(request("image", &link, None))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::FORBIDDEN);
        let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["error"], "forbidden");
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn http_serves_symlink_inside_root() {
        use std::os::unix::fs::symlink;

        let env = TestEnv::new(320);
        let target = env.file("photo.png", b"original");
        let key = env.key(&target);
        std::fs::write(env.cache_file(&key, "jpg"), b"jpeg-body").unwrap();
        let link = env.root.join("inside.png");
        symlink(&target, &link).unwrap();

        let response = app(&env.state)
            .oneshot(request("image", &link, None))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        assert_eq!(body.as_ref(), b"jpeg-body".as_slice());
    }

    #[tokio::test]
    async fn http_returns_503_from_cached_deterministic_failure() {
        let env = TestEnv::new(320);
        let source = env.file("broken.png", b"not an image");
        let key = env.key(&source);
        std::fs::write(env.cache_file(&key, "fail"), "corrupt file").unwrap();

        let response = app(&env.state)
            .oneshot(request("image", &source, None))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
        let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["error"], "service_unavailable");
        assert_eq!(json["message"], "corrupt file");
    }

    #[tokio::test]
    async fn image_thumbnail_does_not_upscale_and_caps_large_images() {
        if !available("ffmpeg") || !available("ffprobe") {
            eprintln!("skipping: ffmpeg/ffprobe not available");
            return;
        }
        let env = TestEnv::new(320);

        let tiny = env.file("tiny.bmp", &bmp(16, 16));
        let thumbnail = super::generate(&env.state, ThumbnailKind::Image, &tiny)
            .await
            .unwrap();
        assert_eq!(image_size(&thumbnail.path), (16, 16));

        let big = env.file("big.bmp", &bmp(800, 600));
        let thumbnail = super::generate(&env.state, ThumbnailKind::Image, &big)
            .await
            .unwrap();
        assert_eq!(image_size(&thumbnail.path), (320, 240));
    }

    fn available(tool: &str) -> bool {
        std::process::Command::new(tool)
            .arg("-version")
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
            .is_ok()
    }

    fn image_size(path: &Path) -> (u32, u32) {
        let output = std::process::Command::new("ffprobe")
            .args([
                "-v",
                "error",
                "-select_streams",
                "v:0",
                "-show_entries",
                "stream=width,height",
                "-of",
                "csv=p=0",
            ])
            .arg(path)
            .output()
            .unwrap();
        let text = String::from_utf8_lossy(&output.stdout);
        let mut parts = text.trim().split(',');
        let width = parts.next().unwrap().parse().unwrap();
        let height = parts.next().unwrap().parse().unwrap();
        (width, height)
    }

    fn bmp(width: u32, height: u32) -> Vec<u8> {
        let row = (width * 3).div_ceil(4) * 4;
        let pixels = row * height;
        let mut data = vec![0u8; 54 + pixels as usize];
        data[0..2].copy_from_slice(b"BM");
        data[2..6].copy_from_slice(&(54 + pixels).to_le_bytes());
        data[10..14].copy_from_slice(&54u32.to_le_bytes());
        data[14..18].copy_from_slice(&40u32.to_le_bytes());
        data[18..22].copy_from_slice(&(width as i32).to_le_bytes());
        data[22..26].copy_from_slice(&(height as i32).to_le_bytes());
        data[26..28].copy_from_slice(&1u16.to_le_bytes());
        data[28..30].copy_from_slice(&24u16.to_le_bytes());
        data[34..38].copy_from_slice(&pixels.to_le_bytes());
        for y in 0..height {
            for x in 0..width {
                let offset = 54 + (y * row + x * 3) as usize;
                data[offset..offset + 3].copy_from_slice(&[0x30, 0x60, 0x90]);
            }
        }
        data
    }
}
