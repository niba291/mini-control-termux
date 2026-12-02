use std::{
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

use tokio::fs;

use crate::core::error::AppError;

use super::path::{io_error, resolve};

/// Entradas por página cuando el cliente no indica `page_size`.
pub const DEFAULT_PAGE_SIZE: usize = 200;

/// Tope de entradas por página, para no permitir respuestas gigantes.
pub const MAX_PAGE_SIZE: usize = 1000;

/// Paginación pedida por el cliente, ya normalizada.
#[derive(Debug, Clone, Copy)]
pub struct Pagination {
    pub page: usize,
    pub size: usize,
}

impl Pagination {
    /// Normaliza `page`/`page_size`. `page` empieza en 1 y `page_size`
    /// se limita a [`MAX_PAGE_SIZE`].
    pub fn new(page: Option<usize>, page_size: Option<usize>) -> Self {
        Self {
            page: page.unwrap_or(1).max(1),
            size: page_size
                .unwrap_or(DEFAULT_PAGE_SIZE)
                .clamp(1, MAX_PAGE_SIZE),
        }
    }
}

#[derive(Debug)]
pub struct DirEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub modified: Option<u64>,
}

#[derive(Debug)]
pub struct ListOutcome {
    pub path: String,
    pub entries: Vec<DirEntry>,
    pub total: usize,
    pub page: usize,
    pub page_size: usize,
}

/// Entrada "barata" recolectada antes de paginar: solo nombre, ruta y si es
/// directorio. No se pide metadata aquí para no hacer `stat` de miles de
/// archivos que quizá ni se devuelvan.
struct PendingEntry {
    name: String,
    path: PathBuf,
    is_dir: bool,
}

/// Lista `path` bajo `root` (el propio `root` cuando `path` está vacío).
///
/// Solo se lee la metadata de las entradas que pertenecen a la página pedida.
/// Se ordena por directorios primero y luego por nombre (case-insensitive),
/// de modo que la paginación sea estable entre llamadas.
pub async fn list(
    root: &Path,
    path: Option<&str>,
    pagination: Pagination,
) -> Result<ListOutcome, AppError> {
    let requested = match path.filter(|path| !path.is_empty()) {
        Some(path) => resolve(root, path),
        None => root.to_path_buf(),
    };

    let dir = fs::canonicalize(&requested)
        .await
        .map_err(|err| io_error(err, &requested))?;

    if !dir.starts_with(root) {
        return Err(AppError::Forbidden(format!(
            "path outside the allowed root: {}",
            requested.display()
        )));
    }

    let metadata = fs::metadata(&dir)
        .await
        .map_err(|err| io_error(err, &dir))?;

    if !metadata.is_dir() {
        return Err(AppError::BadRequest(format!(
            "not a directory: {}",
            dir.display()
        )));
    }

    let mut read_dir = fs::read_dir(&dir).await.map_err(|err| io_error(err, &dir))?;
    let mut pending = Vec::new();

    while let Some(entry) = read_dir
        .next_entry()
        .await
        .map_err(|err| io_error(err, &dir))?
    {
        let file_type = entry
            .file_type()
            .await
            .map_err(|err| io_error(err, &entry.path()))?;

        pending.push(PendingEntry {
            name: entry.file_name().to_string_lossy().into_owned(),
            path: entry.path(),
            is_dir: file_type.is_dir(),
        });
    }

    pending.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    let total = pending.len();
    let start = pagination
        .page
        .saturating_sub(1)
        .saturating_mul(pagination.size)
        .min(total);
    let end = start.saturating_add(pagination.size).min(total);

    let mut entries = Vec::with_capacity(end - start);
    for pending_entry in pending.into_iter().skip(start).take(end - start) {
        entries.push(describe(pending_entry).await?);
    }

    Ok(ListOutcome {
        path: dir.to_string_lossy().into_owned(),
        entries,
        total,
        page: pagination.page,
        page_size: pagination.size,
    })
}

async fn describe(entry: PendingEntry) -> Result<DirEntry, AppError> {
    // `symlink_metadata` igual que `DirEntry::metadata`: no sigue symlinks,
    // manteniendo el tamaño del enlace y no del destino.
    let metadata = fs::symlink_metadata(&entry.path).await.ok();

    let is_dir = metadata
        .as_ref()
        .map(|metadata| metadata.is_dir())
        .unwrap_or(entry.is_dir);

    Ok(DirEntry {
        name: entry.name,
        path: entry.path.to_string_lossy().into_owned(),
        is_dir,
        size: if is_dir {
            0
        } else {
            metadata.as_ref().map_or(0, |metadata| metadata.len())
        },
        modified: metadata
            .as_ref()
            .and_then(|metadata| metadata.modified().ok())
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
            .map(|duration| duration.as_secs()),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{collections::HashSet, fs as std_fs};

    #[test]
    fn pagination_defaults_and_clamps() {
        let default = Pagination::new(None, None);
        assert_eq!((default.page, default.size), (1, DEFAULT_PAGE_SIZE));

        let clamped = Pagination::new(Some(0), Some(0));
        assert_eq!((clamped.page, clamped.size), (1, 1));

        let capped = Pagination::new(Some(3), Some(MAX_PAGE_SIZE + 500));
        assert_eq!((capped.page, capped.size), (3, MAX_PAGE_SIZE));
    }

    #[tokio::test]
    async fn paginates_entries_and_reports_total() {
        let root = unique_temp_dir();
        std_fs::create_dir_all(root.join("zdir")).unwrap();
        for name in ["a.txt", "b.txt", "c.txt", "d.txt", "e.txt"] {
            std_fs::write(root.join(name), b"x").unwrap();
        }

        // Primera página: solo 2 entradas, pero el total es 6.
        let first = list(&root, None, Pagination::new(Some(1), Some(2)))
            .await
            .unwrap();
        assert_eq!(first.total, 6);
        assert_eq!(first.entries.len(), 2);
        assert_eq!(first.page, 1);
        assert_eq!(first.page_size, 2);

        // Los directorios van primero.
        assert!(first.entries[0].is_dir);
        assert_eq!(first.entries[0].name, "zdir");
        assert!(!first.entries[1].is_dir);
        assert_eq!(first.entries[1].name, "a.txt");

        // Recorremos todas las páginas y comprobamos que no hay duplicados
        // ni entradas perdidas.
        let mut seen = HashSet::new();
        for page in 1..=3 {
            let outcome = list(&root, None, Pagination::new(Some(page), Some(2)))
                .await
                .unwrap();
            assert_eq!(outcome.total, 6);
            for entry in outcome.entries {
                assert!(seen.insert(entry.name), "entrada repetida");
            }
        }
        assert_eq!(seen.len(), 6);

        // Una página más allá del final devuelve 0 entradas y el total real.
        let past_end = list(&root, None, Pagination::new(Some(99), Some(2)))
            .await
            .unwrap();
        assert!(past_end.entries.is_empty());
        assert_eq!(past_end.total, 6);

        std_fs::remove_dir_all(&root).unwrap();
    }

    fn unique_temp_dir() -> PathBuf {
        use std::time::{SystemTime, UNIX_EPOCH};
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!(
            "pocket-list-test-{}-{nanos}",
            std::process::id()
        ))
    }
}

