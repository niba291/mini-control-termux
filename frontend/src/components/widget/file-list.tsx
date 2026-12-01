"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createDirectory,
  deleteFile,
  downloadFile,
  FileEntry,
  ListResponse,
  listFiles,
  renameFile,
  uploadFile,
} from "@/utils/api";
import FileItem from "@/components/ui/file-item";
import Breadcrumb from "@/components/ui/breadcrumb";
import ContextMenu, { MenuItem } from "@/components/ui/context-menu";
import ViewOptions from "@/components/widget/view-options";
import { FileTypeFilter, formatBytes, matchesTypeFilter } from "@/utils/media";
import { TEXT } from "@/config/texts";

interface FileListProps {
  path: string;
  onNavigate: (path: string) => void;
  onFileSelect: (entry: FileEntry) => void;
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

const VIEW_OPTIONS_KEY = "mini-control:view-options";

interface StoredViewOptions {
  showHidden: boolean;
  typeFilter: FileTypeFilter;
}

function readStoredViewOptions(): Partial<StoredViewOptions> | null {
  try {
    const raw = window.localStorage.getItem(VIEW_OPTIONS_KEY);
    return raw ? (JSON.parse(raw) as Partial<StoredViewOptions>) : null;
  } catch {
    return null;
  }
}

function writeStoredViewOptions(options: StoredViewOptions) {
  try {
    window.localStorage.setItem(VIEW_OPTIONS_KEY, JSON.stringify(options));
  } catch {
    return;
  }
}

export default function FileList({ path, onNavigate, onFileSelect }: FileListProps) {
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [newMenuOpen, setNewMenuOpen] = useState(false);

  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    entry?: FileEntry;
  } | null>(null);

  const [clipboard, setClipboard] = useState<FileEntry | null>(null);

  const [showHidden, setShowHidden] = useState(false);
  const [typeFilter, setTypeFilter] = useState<FileTypeFilter>("all");
  const [viewOptionsLoaded, setViewOptionsLoaded] = useState(false);

  const [creating, setCreating] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadInProgress, setUploadInProgress] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadLoaded, setUploadLoaded] = useState(0);
  const [uploadTotal, setUploadTotal] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [renaming, setRenaming] = useState<FileEntry | null>(null);
  const [renameName, setRenameName] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const [deleting, setDeleting] = useState<FileEntry | null>(null);

  const breadcrumbs = useMemo(() => buildBreadcrumbs(path), [path]);

  const load = useCallback(async (p: string) => {
    setLoading(true);
    setError(null);
    try {
      const data: ListResponse = await listFiles(p);
      setEntries(data.entries);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : TEXT.files.errors.load
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(path);
    setSearch("");
  }, [path, load]);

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

  useEffect(() => {
    const stored = readStoredViewOptions();
    if (stored) {
      if (typeof stored.showHidden === "boolean") {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setShowHidden(stored.showHidden);
      }
      if (stored.typeFilter) {
        setTypeFilter(stored.typeFilter);
      }
    }
    setViewOptionsLoaded(true);
  }, []);

  useEffect(() => {
    if (!viewOptionsLoaded) return;
    writeStoredViewOptions({ showHidden, typeFilter });
  }, [showHidden, typeFilter, viewOptionsLoaded]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (!showHidden && entry.name.startsWith(".")) return false;
      if (!matchesTypeFilter(entry.name, entry.is_dir, typeFilter)) return false;
      if (q && !entry.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [entries, search, showHidden, typeFilter]);

  const parentPath = getParentPath(path);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const name = folderName.trim();
    if (!name) {
      setCreateError(TEXT.files.errors.emptyName);
      return;
    }
    if (/[\\/:*?"<>|]/.test(name)) {
      setCreateError(TEXT.files.errors.invalidName);
      return;
    }

    const targetPath = joinPath(path, name);
    try {
      await createDirectory(targetPath);
      setFolderName("");
      setCreating(false);
      await load(path);
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : TEXT.files.errors.create
      );
    }
  };

  const handleCancelCreate = () => {
    setFolderName("");
    setCreateError(null);
    setCreating(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setUploadError(null);
    setUploadProgress(0);
    setUploadLoaded(0);
    setUploadTotal(file?.size ?? 0);
  };

  const handleUpload = async () => {
    if (!selectedFile || uploadInProgress) return;

    const targetPath = joinPath(path, selectedFile.name);
    setUploadError(null);
    setUploadInProgress(true);
    setUploadProgress(0);

    try {
      await uploadFile(targetPath, selectedFile, (progress) => {
        setUploadProgress(progress.percent);
        setUploadLoaded(progress.loaded);
        setUploadTotal(progress.total);
      });
      setSelectedFile(null);
      setUploading(false);
      setUploadProgress(0);
      setUploadLoaded(0);
      setUploadTotal(0);
      await load(path);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : TEXT.error.uploadFile
      );
    } finally {
      setUploadInProgress(false);
    }
  };

  const handleCancelUpload = () => {
    if (uploadInProgress) return;
    setSelectedFile(null);
    setUploadError(null);
    setUploading(false);
    setUploadProgress(0);
    setUploadLoaded(0);
    setUploadTotal(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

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
      setRenameError(TEXT.files.errors.emptyName);
      return;
    }
    if (/[\\/:*?"<>|]/.test(newName)) {
      setRenameError(TEXT.files.errors.invalidName);
      return;
    }
    if (newName === renaming.name) {
      setRenaming(null);
      return;
    }

    const targetPath = joinPath(path, newName);
    try {
      await renameFile(renaming.path, targetPath);
      setRenaming(null);
      setRenameName("");
      await load(path);
    } catch (err) {
      setRenameError(err instanceof Error ? err.message : TEXT.files.errors.rename);
    }
  };

  const handleCancelRename = () => {
    setRenaming(null);
    setRenameName("");
    setRenameError(null);
  };

  const handleStartDelete = (entry: FileEntry) => {
    setDeleting(entry);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteFile(deleting.path, deleting.is_dir);
      setDeleting(null);
      await load(path);
    } catch (err) {
      setDeleting(null);
      setError(
        err instanceof Error ? err.message : TEXT.error.deleteElement
      );
    }
  };

  const handleCancelDelete = () => {
    setDeleting(null);
  };

  const handleDownload = (entry: FileEntry) => {
    downloadFile(entry.path, entry.name);
  };

  const openEntryMenu = (entry: FileEntry, x: number, y: number) => {
    setMenu({ x, y, entry });
  };

  const openBackgroundMenu = (x: number, y: number) => {
    setMenu({ x, y });
  };

  const isSameOrInside = (targetPath: string, sourcePath: string) =>
    targetPath === sourcePath || targetPath.startsWith(`${sourcePath}/`);

  const moveEntryTo = async (
    source: FileEntry,
    targetDirPath: string
  ): Promise<boolean> => {

    if (getParentPath(source.path) === targetDirPath) return false;
    if (source.is_dir && isSameOrInside(targetDirPath, source.path)) return false;

    const targetPath = joinPath(targetDirPath, source.name);
    try {
      await renameFile(source.path, targetPath);
      await load(path);
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : TEXT.error.moveElement
      );
      return false;
    }
  };

  const handleDropEntry = (source: FileEntry, target: FileEntry) => {
    if (!target.is_dir) return;
    moveEntryTo(source, target.path);
  };

  const handleDropOnPath = (source: FileEntry, targetPath: string) => {
    moveEntryTo(source, targetPath);
  };

  const handlePaste = async () => {
    if (!clipboard) return;
    const moved = await moveEntryTo(clipboard, path);
    if (moved) setClipboard(null);
  };

  const menuItems: MenuItem[] = menu?.entry
    ? [
        ...(menu.entry.is_dir
          ? []
          : [
              {
                label: TEXT.action.download,
                icon: "⬇️",
                onClick: () => handleDownload(menu.entry!),
              },
            ]),
        {
          label: TEXT.action.cut,
          icon: "✂️",
          onClick: () => setClipboard(menu.entry!),
        },
        {
          label: TEXT.action.rename,
          icon: "✏️",
          onClick: () => handleStartRename(menu.entry!),
        },
        {
          label: TEXT.action.delete,
          icon: "🗑️",
          danger: true,
          onClick: () => handleStartDelete(menu.entry!),
        },
      ]
    : [
        ...(clipboard
          ? [
              {
                label: TEXT.files.pasteName(clipboard.name),
                icon: "📋",
                onClick: handlePaste,
              },
            ]
          : []),
        {
          label: TEXT.action.newFolder,
          icon: "📁",
          onClick: () => {
            setCreateError(null);
            setCreating(true);
          },
        },
        {
          label: TEXT.action.uploadFile,
          icon: "📤",
          onClick: () => {
            setUploadError(null);
            setSelectedFile(null);
            setUploading(true);
          },
        },
      ];

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center gap-4 px-6 py-3 border-b border-zinc-200 dark:border-zinc-800">
        <div className="relative flex-1 max-w-2xl">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400 text-sm">
            🔍
          </span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={TEXT.placeholder.search}
            className="w-full pl-10 pr-4 py-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-sm text-zinc-800 dark:text-zinc-200 placeholder-zinc-500 outline-none focus:bg-white dark:focus:bg-zinc-900 focus:ring-2 focus:ring-blue-500/40 border border-transparent focus:border-blue-500/40 transition"
          />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <ViewOptions
            showHidden={showHidden}
            onShowHiddenChange={setShowHidden}
            typeFilter={typeFilter}
            onTypeFilterChange={setTypeFilter}
          />
          <div className="relative">
            <button
              onClick={() => setNewMenuOpen((open) => !open)}
              className="flex items-center gap-2 pl-4 pr-5 py-2.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-sm hover:shadow text-sm font-medium text-zinc-700 dark:text-zinc-200 transition"
            >
              <span className="text-blue-600 text-lg leading-none">+</span>
              {TEXT.button.new}
            </button>

            {newMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setNewMenuOpen(false)}
                />
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-xl py-2 z-20">
                  <button
                    onClick={() => {
                      setNewMenuOpen(false);
                      setCreateError(null);
                      setCreating(true);
                    }}
                    className="w-full flex items-center gap-3 text-left px-4 py-2.5 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    📁 {TEXT.button.newFolder}
                  </button>
                  <button
                    onClick={() => {
                      setNewMenuOpen(false);
                      setUploadError(null);
                      setSelectedFile(null);
                      setUploading(true);
                    }}
                    className="w-full flex items-center gap-3 text-left px-4 py-2.5 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    📤 {TEXT.button.uploadFile}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-6 py-2.5 border-b border-zinc-200 dark:border-zinc-800">
        <Breadcrumb
          items={breadcrumbs}
          onSelect={onNavigate}
          onDropOnPath={handleDropOnPath}
        />
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
            {filteredEntries.length === entries.length
              ? `${entries.length} ${
                  entries.length === 1 ? "elemento" : "elementos"
                }`
              : `${filteredEntries.length} de ${entries.length}`}
          </span>
          {loading && (
            <span className="text-[10px] text-zinc-500 animate-pulse">
              cargando…
            </span>
          )}
          <button
            onClick={() => parentPath && onNavigate(parentPath)}
            disabled={!parentPath || loading}
            className="px-3 py-1.5 text-xs font-medium rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            ⬆ {TEXT.button.upLevel}
          </button>
        </div>
      </div>

      {clipboard && (
        <div className="flex items-center justify-between gap-3 px-6 py-2 bg-blue-50 dark:bg-blue-900/20 border-b border-blue-200 dark:border-blue-800 text-xs text-blue-700 dark:text-blue-300">
          <span className="truncate">
            ✂️ <strong>{clipboard.name}</strong> listo para pegar — abre una
            carpeta y usa «Pegar» (click derecho en el fondo)
          </span>
          <button
            onClick={() => setClipboard(null)}
            className="shrink-0 underline underline-offset-4 hover:text-blue-900 dark:hover:text-blue-100"
          >
            Cancelar
          </button>
        </div>
      )}

      <div className="flex-1 overflow-auto px-6 py-4">
        {error ? (
          <div className="p-6 text-center text-red-500 dark:text-red-400">
            <p className="font-medium">{error}</p>
            <button
              onClick={() => load(path)}
              className="mt-3 text-xs underline underline-offset-4 hover:text-red-700 dark:hover:text-red-300"
            >
              {TEXT.button.retry}
            </button>
          </div>
        ) : (
          <div
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden"
            onContextMenu={(e) => {
              e.preventDefault();
              openBackgroundMenu(e.clientX, e.clientY);
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                openBackgroundMenu(e.clientX, e.clientY);
              }
            }}
          >
            <div className="grid grid-cols-[1fr_110px_150px_40px] gap-4 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              <span>{TEXT.label.name}</span>
              <span>{TEXT.label.size}</span>
              <span>{TEXT.label.modified}</span>
              <span></span>
            </div>

            {filteredEntries.length === 0 && !loading && (
              <div className="px-4 py-16 text-center text-zinc-400 text-sm">
                {search
                  ? `Sin resultados para "${search}"`
                  : entries.length > 0
                  ? TEXT.message.noMatchingElements
                  : TEXT.message.emptyFolder}
              </div>
            )}

            {filteredEntries.map((entry) => (
              <FileItem
                key={entry.path}
                entry={entry}
                onEnter={(e) => onNavigate(e.path)}
                onSelect={onFileSelect}
                onRequestMenu={openEntryMenu}
                onDropEntry={handleDropEntry}
                isCut={clipboard?.path === entry.path}
              />
            ))}
          </div>
        )}
      </div>

      {creating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-zinc-900 p-6 rounded-2xl shadow-2xl w-full max-w-md border border-zinc-200 dark:border-zinc-800"
          >
            <h3 className="text-base font-medium text-zinc-900 dark:text-white mb-4">
              {TEXT.modal.newFolder}
            </h3>
            <input
              ref={folderInputRef}
              autoFocus
              value={folderName}
              onChange={(e) => {
                setFolderName(e.target.value);
                setCreateError(null);
              }}
              placeholder={TEXT.placeholder.folderName}
              className="w-full px-3 py-2.5 text-sm border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {createError && (
              <p className="mt-2 text-xs text-red-500">{createError}</p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCancelCreate}
                className="px-4 py-2 text-sm rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                {TEXT.button.cancel}
              </button>
              <button
                type="submit"
                disabled={!folderName.trim()}
                className="px-4 py-2 text-sm font-medium rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:bg-zinc-300 disabled:cursor-not-allowed transition"
              >
                {TEXT.button.create}
              </button>
            </div>
          </form>
        </div>
      )}

      {uploading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl shadow-2xl w-full max-w-md border border-zinc-200 dark:border-zinc-800">
            <h3 className="text-base font-medium text-zinc-900 dark:text-white mb-4">
              {TEXT.modal.uploadFile}
            </h3>
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileChange}
              disabled={uploadInProgress}
              className="w-full text-xs text-zinc-700 dark:text-zinc-300 file:mr-4 file:py-1.5 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 dark:file:bg-zinc-800 dark:file:text-blue-300 dark:hover:file:bg-zinc-700 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            />
            {selectedFile && (
              <div className="mt-3 space-y-2">
                <p className="text-xs text-zinc-500 truncate" title={selectedFile.name}>
                  📄 {selectedFile.name} ({formatBytes(selectedFile.size)})
                </p>

                {(uploadInProgress || uploadProgress > 0) && (
                  <>
                    <div className="flex items-center justify-between text-xs text-zinc-500">
                      <span>{TEXT.button.uploading}</span>
                      <span>{uploadProgress}% · {formatBytes(uploadLoaded)} / {formatBytes(uploadTotal)}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all duration-200"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </>
                )}
              </div>
            )}
            {uploadError && <p className="mt-2 text-xs text-red-500">{uploadError}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={handleCancelUpload}
                disabled={uploadInProgress}
                className="px-4 py-2 text-sm rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                {TEXT.button.cancel}
              </button>
              <button
                onClick={handleUpload}
                disabled={!selectedFile || uploadInProgress}
                className="px-4 py-2 text-sm font-medium rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:bg-zinc-300 disabled:cursor-not-allowed transition"
              >
                {uploadInProgress ? TEXT.button.uploading : TEXT.button.upload}
              </button>
            </div>
          </div>
        </div>
      )}

      {renaming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <form
            onSubmit={handleRename}
            className="bg-white dark:bg-zinc-900 p-6 rounded-2xl shadow-2xl w-full max-w-md border border-zinc-200 dark:border-zinc-800"
          >
            <h3 className="text-base font-medium text-zinc-900 dark:text-white mb-4">
              {TEXT.modal.rename}
            </h3>
            <input
              ref={renameInputRef}
              autoFocus
              value={renameName}
              onChange={(e) => {
                setRenameName(e.target.value);
                setRenameError(null);
              }}
              className="w-full px-3 py-2.5 text-sm border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {renameError && (
              <p className="mt-2 text-xs text-red-500">{renameError}</p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCancelRename}
                className="px-4 py-2 text-sm rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                {TEXT.button.cancel}
              </button>
              <button
                type="submit"
                disabled={!renameName.trim()}
                className="px-4 py-2 text-sm font-medium rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:bg-zinc-300 disabled:cursor-not-allowed transition"
              >
                {TEXT.button.rename}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl shadow-2xl w-full max-w-md border border-zinc-200 dark:border-zinc-800">
            <h3 className="text-base font-medium text-zinc-900 dark:text-white mb-2">
              {TEXT.modal.confirmDelete(deleting.name)}
            </h3>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {TEXT.message.cannotUndo}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={handleCancelDelete}
                className="px-4 py-2 text-sm rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                {TEXT.button.cancel}
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2 text-sm font-medium rounded-full bg-red-600 text-white hover:bg-red-700 transition"
              >
                {TEXT.button.delete}
              </button>
            </div>
          </div>
        </div>
      )}

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menuItems}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
