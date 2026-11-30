"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createDirectory,
  deleteFile,
  FileEntry,
  ListResponse,
  listFiles,
  renameFile,
  uploadFile,
} from "@/utils/api";
import FileItem from "@/components/ui/file-item";
import Breadcrumb from "@/components/ui/breadcrumb";

interface FileListProps {
  initialPath?: string;
  onFileSelect?: (entry: FileEntry) => void;
  onPathChange?: () => void;
}

function buildBreadcrumbs(currentPath: string) {
  const parts = currentPath.split("/").filter(Boolean);
  const items: { name: string; path: string }[] = [];
  let acc = "";
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : `/${part}`;
    items.push({ name: part, path: acc });
  }
  return items;
}

function getParentPath(path: string): string | null {
  const normalized = (path || "/").replace(/\/+$/, "") || "/";
  if (normalized === "/") return null;
  const parent = normalized.split("/").slice(0, -1).join("/") || "/";
  return parent;
}

function joinPath(parent: string, name: string) {
  const normalized = (parent || "/").replace(/\/+$/, "");
  return `${normalized}/${name}`;
}

export default function FileList({
  onFileSelect,
  onPathChange,
}: FileListProps) {
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [currentPath, setCurrentPath] = useState<string>("/");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [renaming, setRenaming] = useState<FileEntry | null>(null);
  const [renameName, setRenameName] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const [deleting, setDeleting] = useState<FileEntry | null>(null);

  const breadcrumbs = useMemo(() => buildBreadcrumbs(currentPath), [currentPath]);

  const load = useCallback(
    async (path?: string) => {
      setLoading(true);
      setError(null);
      try {
        const data: ListResponse = await listFiles(path);
        setEntries(data.entries);
        setCurrentPath(data.path);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Error al cargar los archivos"
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const navigateTo = useCallback(
    async (path: string) => {
      const url = `${window.location.pathname}?path=${encodeURIComponent(
        path
      )}`;
      window.history.pushState(null, "", url);
      await load(path);
      onPathChange?.();
    },
    [load, onPathChange]
  );

  useEffect(() => {
    // Si la URL trae ?path= al cargar, usarla como punto de partida
    const params = new URLSearchParams(window.location.search);
    const pathParam = params.get("path");
    if (pathParam && pathParam !== currentPath) {
      load(pathParam);
    }

    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const path = params.get("path") || "/";
      load(path);
      onPathChange?.();
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (creating && folderInputRef.current) {
      folderInputRef.current.focus();
    }
    if (uploading && fileInputRef.current) {
      fileInputRef.current.click();
    }
    if (renaming && renameInputRef.current) {
      renameInputRef.current.focus();
    }
  }, [creating, uploading, renaming]);

  const handleEnter = (entry: FileEntry) => {
    navigateTo(entry.path);
  };

  const handleSelect = (entry: FileEntry) => {
    onFileSelect?.(entry);
  };

  const handleBreadcrumb = (path: string) => {
    navigateTo(path);
  };

  const parentPath = getParentPath(currentPath);
  const handleGoUp = () => {
    if (parentPath) navigateTo(parentPath);
  };

  /* --- crear carpeta --- */
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const name = folderName.trim();
    if (!name) {
      setCreateError("El nombre no puede estar vacío");
      return;
    }
    if (/[\\/:*?"<>|]/.test(name)) {
      setCreateError("El nombre contiene caracteres no permitidos");
      return;
    }

    const targetPath = joinPath(currentPath, name);
    try {
      await createDirectory(targetPath);
      setFolderName("");
      setCreating(false);
      await load(currentPath);
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Error al crear la carpeta"
      );
    }
  };

  const handleCancelCreate = () => {
    setFolderName("");
    setCreateError(null);
    setCreating(false);
  };

  /* --- subir archivo --- */
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setUploadError(null);

    if (!file) return;

    const targetPath = joinPath(currentPath, file.name);
    try {
      await uploadFile(targetPath, file);
      setSelectedFile(null);
      setUploading(false);
      await load(currentPath);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Error al subir el archivo"
      );
    }
  };

  const handleCancelUpload = () => {
    setSelectedFile(null);
    setUploadError(null);
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  /* --- renombrar --- */
  const handleStartRename = (entry: FileEntry) => {
    setRenameName(entry.name);
    setRenameError(null);
    setRenaming(entry);
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    setRenameError(null);
    if (!renaming) return;

    const newName = renameName.trim();
    if (!newName) {
      setRenameError("El nombre no puede estar vacío");
      return;
    }
    if (/[\\/:*?"<>|]/.test(newName)) {
      setRenameError("El nombre contiene caracteres no permitidos");
      return;
    }
    if (newName === renaming.name) {
      setRenaming(null);
      return;
    }

    const targetPath = joinPath(getParentPath(currentPath) || "/", newName);
    try {
      await renameFile(renaming.path, targetPath);
      setRenaming(null);
      setRenameName("");
      await load(currentPath);
    } catch (err) {
      setRenameError(
        err instanceof Error ? err.message : "Error al renombrar"
      );
    }
  };

  const handleCancelRename = () => {
    setRenaming(null);
    setRenameName("");
    setRenameError(null);
  };

  /* --- eliminar --- */
  const handleStartDelete = (entry: FileEntry) => {
    setDeleting(entry);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteFile(deleting.path, deleting.is_dir);
      setDeleting(null);
      await load(currentPath);
    } catch (err) {
      setDeleting(null);
      setError(
        err instanceof Error ? err.message : "Error al eliminar el elemento"
      );
    }
  };

  const handleCancelDelete = () => {
    setDeleting(null);
  };

  if (error) {
    return (
      <div className="p-6 text-center text-red-500 dark:text-red-400">
        <p className="font-medium">{error}</p>
        <button
          onClick={() => load()}
          className="mt-3 text-xs underline underline-offset-4 hover:text-red-700 dark:hover:text-red-300"
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Breadcrumb items={breadcrumbs} onSelect={handleBreadcrumb} />
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleGoUp}
            disabled={!parentPath || loading}
            className="px-3 py-1.5 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900/50 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            ⬆ Subir nivel
          </button>
          <button
            onClick={() => {
              setCreateError(null);
              setCreating(true);
            }}
            disabled={loading || uploading}
            className="px-3 py-1.5 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            + Nueva carpeta
          </button>
          <button
            onClick={() => {
              setUploadError(null);
              setSelectedFile(null);
              setUploading(true);
            }}
            disabled={loading || creating}
            className="px-3 py-1.5 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            📤 Subir archivo
          </button>
          {loading && (
            <span className="text-[10px] text-zinc-500 animate-pulse">
              cargando…
            </span>
          )}
        </div>
      </div>

      {/* Dialog: Nueva carpeta */}
      {creating && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900/60 backdrop-blur-sm z-10">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-zinc-900 p-5 rounded-lg shadow-xl w-full max-w-md border border-zinc-200 dark:border-zinc-800"
          >
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                Nombre de la carpeta
              </label>
              <input
                ref={folderInputRef}
                autoFocus
                value={folderName}
                onChange={(e) => {
                  setFolderName(e.target.value);
                  setCreateError(null);
                }}
                placeholder="ej. mis-documentos"
                className="w-full px-3 py-2 text-sm border border-zinc-300 dark:border-zinc-700 rounded bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {createError && (
                <p className="mt-1 text-xs text-red-500">{createError}</p>
              )}
            </div>
            <div className="mt-4 flex items-end gap-2">
              <button
                type="button"
                onClick={handleCancelCreate}
                className="px-3 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!folderName.trim()}
                className="px-3 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 disabled:bg-zinc-300 disabled:cursor-not-allowed transition-colors"
              >
                Crear
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dialog: Subir archivo */}
      {uploading && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900/60 backdrop-blur-sm z-10">
          <div className="bg-white dark:bg-zinc-900 p-5 rounded-lg shadow-xl w-full max-w-md border border-zinc-200 dark:border-zinc-800">
            <div className="mb-4">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                Seleccionar archivo
              </label>
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFileChange}
                className="w-full text-xs text-zinc-700 dark:text-zinc-300 file:mr-4 file:py-1 file:px-3 file:rounded file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 dark:file:bg-zinc-800 dark:file:text-blue-300 dark:hover:file:bg-zinc-700 cursor-pointer"
              />
              {selectedFile && (
                <p className="mt-2 text-xs text-zinc-500 truncate" title={selectedFile.name}>
                  📄 {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </p>
              )}
              {uploadError && <p className="mt-1 text-xs text-red-500">{uploadError}</p>}
            </div>
            <div className="flex items-end gap-2">
              <button
                onClick={handleCancelUpload}
                className="px-3 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  if (fileInputRef.current) fileInputRef.current.click();
                }}
                disabled={!selectedFile}
                className="px-3 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 disabled:bg-zinc-300 disabled:cursor-not-allowed transition-colors"
              >
                Subir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dialog: Renombrar */}
      {renaming && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900/60 backdrop-blur-sm z-10">
          <form
            onSubmit={handleRename}
            className="bg-white dark:bg-zinc-900 p-5 rounded-lg shadow-xl w-full max-w-md border border-zinc-200 dark:border-zinc-800"
          >
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                Renombrar {"\"" + renaming.name + "\""}
              </label>
              <input
                ref={renameInputRef}
                autoFocus
                value={renameName}
                onChange={(e) => {
                  setRenameName(e.target.value);
                  setRenameError(null);
                }}
                className="w-full px-3 py-2 text-sm border border-zinc-300 dark:border-zinc-700 rounded bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {renameError && (
                <p className="mt-1 text-xs text-red-500">{renameError}</p>
              )}
            </div>
            <div className="mt-4 flex items-end gap-2">
              <button
                type="button"
                onClick={handleCancelRename}
                className="px-3 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!renameName.trim()}
                className="px-3 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 disabled:bg-zinc-300 disabled:cursor-not-allowed transition-colors"
              >
                Renombrar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dialog: Eliminar */}
      {deleting && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900/60 backdrop-blur-sm z-10">
          <div className="bg-white dark:bg-zinc-900 p-5 rounded-lg shadow-xl w-full max-w-md border border-zinc-200 dark:border-zinc-800 text-center">
            <h3 className="text-sm font-medium text-zinc-900 dark:text-white mb-1">
              ¿Eliminar {"\"" + deleting.name + "\""}?
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
              Esta acción no se puede deshacer.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={handleCancelDelete}
                className="px-3 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                className="px-3 py-1.5 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-700 transition-colors"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto relative">
        {entries.length === 0 && !loading && !error && (
          <div className="px-4 py-12 text-center text-zinc-400 text-sm">
            Sin elementos
          </div>
        )}
        {entries.map((entry) => (
          <FileItem
            key={entry.path}
            entry={entry}
            onEnter={handleEnter}
            onSelect={handleSelect}
            onRename={handleStartRename}
            onDelete={handleStartDelete}
          />
        ))}
      </div>
    </div>
  );
}
