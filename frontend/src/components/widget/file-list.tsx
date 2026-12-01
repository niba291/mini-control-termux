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
import Button from "@/components/ui/button";
import Dialog from "@/components/ui/dialog";
import EmptyState from "@/components/ui/empty-state";
import ErrorState from "@/components/ui/error-state";
import Input from "@/components/ui/input";
import ListItem from "@/components/ui/list-item";
import MenuPanel from "@/components/ui/menu-panel";
import SectionLabel from "@/components/ui/section-label";
import { FileTypeFilter, formatBytes, matchesTypeFilter } from "@/utils/media";
import { TEXT } from "@/config/texts";
import { ENV } from "@/config/env";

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

const VIEW_OPTIONS_KEY = `${ENV.storagePrefix}:view-options`;

interface StoredViewOptions {
  showHidden: boolean;
  typeFilter: FileTypeFilter;
}

interface UploadJob {
  id: string;
  name: string;
  size: number;
  progress: number;
  loaded: number;
  status: "uploading" | "completed" | "failed";
  error?: string;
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

  const [showHidden, setShowHidden] = useState(ENV.showHidden);
  const [typeFilter, setTypeFilter] = useState<FileTypeFilter>(ENV.typeFilter);
  const [viewOptionsLoaded, setViewOptionsLoaded] = useState(false);

  const [creating, setCreating] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadJobs, setUploadJobs] = useState<UploadJob[]>([]);
  const [dragOverFiles, setDragOverFiles] = useState(false);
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
  };

  const uploadFilesInBackground = async (files: File[]) => {
    if (files.length === 0) return;

    const jobs: UploadJob[] = files.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}-${file.name}`,
      name: file.name,
      size: file.size,
      progress: 0,
      loaded: 0,
      status: "uploading" as const,
    }));

    for (let index = 0; index < jobs.length; index += 1) {
      const job = jobs[index];
      const file = files[index];
      const targetPath = joinPath(path, file.name);

      try {
        await uploadFile(targetPath, file, (progress) => {
          setUploadJobs((current) =>
            current.map((item) =>
              item.id === job.id
                ? { ...item, progress: progress.percent, loaded: progress.loaded }
                : item
            )
          );
        });

        setUploadJobs((current) =>
          current.map((item) =>
            item.id === job.id
              ? { ...item, progress: 100, loaded: item.size, status: "completed" }
              : item
          )
        );
        await load(path);
      } catch (err) {
        setUploadJobs((current) =>
          current.map((item) =>
            item.id === job.id
              ? {
                  ...item,
                  status: "failed",
                  error: err instanceof Error ? err.message : TEXT.error.uploadFile,
                }
              : item
          )
        );
      }
    }

    setUploading(false);
  };

  const handleUpload = () => {
    if (!selectedFile) return;
    const file = selectedFile;
    setSelectedFile(null);
    setUploading(false);
    void uploadFilesInBackground([file]);
  };

  const handleCancelUpload = () => {
    setSelectedFile(null);
    setUploadError(null);
    setUploading(false);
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

  const handleFileDragEnter = (event: React.DragEvent) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
  };

  const handleFileDragLeave = (event: React.DragEvent) => {
    if (event.currentTarget === event.target) setDragOverFiles(false);
  };

  const handleFileDragOver = (event: React.DragEvent) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const handleFileDrop = (event: React.DragEvent) => {
    event.preventDefault();
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) void uploadFilesInBackground(files);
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
    <div
      className="relative flex flex-col h-full min-h-0"
      onDragEnter={handleFileDragEnter}
      onDragLeave={handleFileDragLeave}
      onDragOver={handleFileDragOver}
      onDrop={handleFileDrop}
    >
      <div className="flex items-center gap-4 px-6 py-3 border-b border-border">
        <div className="relative flex-1 max-w-2xl">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-subtle text-sm">
            🔍
          </span>
          <Input
            variant="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={TEXT.placeholder.search}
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
            <Button
              variant="secondary"
              size="lg"
              pill
              className="gap-2 pl-4 pr-5 shadow-sm hover:shadow"
              onClick={() => setNewMenuOpen((open) => !open)}
            >
              <span className="text-primary text-lg leading-none">+</span>
              {TEXT.button.new}
            </Button>

            {newMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setNewMenuOpen(false)}
                />
                <MenuPanel
                  elevation="lg"
                  className="absolute right-0 mt-2 w-52 py-2 z-20"
                >
                  <ListItem
                    size="lg"
                    leading={<span className="leading-none">📁</span>}
                    onClick={() => {
                      setNewMenuOpen(false);
                      setCreateError(null);
                      setCreating(true);
                    }}
                  >
                    {TEXT.button.newFolder}
                  </ListItem>
                  <ListItem
                    size="lg"
                    leading={<span className="leading-none">📤</span>}
                    onClick={() => {
                      setNewMenuOpen(false);
                      setUploadError(null);
                      setSelectedFile(null);
                      setUploading(true);
                    }}
                  >
                    {TEXT.button.uploadFile}
                  </ListItem>
                </MenuPanel>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-6 py-2.5 border-b border-border">
        <Breadcrumb
          items={breadcrumbs}
          onSelect={onNavigate}
          onDropOnPath={handleDropOnPath}
        />
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-muted whitespace-nowrap">
            {filteredEntries.length === entries.length
              ? `${entries.length} ${
                  entries.length === 1 ? "elemento" : "elementos"
                }`
              : `${filteredEntries.length} de ${entries.length}`}
          </span>
          {loading && (
            <span className="text-[10px] text-muted animate-pulse">
              cargando…
            </span>
          )}
          <Button
            variant="secondary"
            size="sm"
            pill
            onClick={() => parentPath && onNavigate(parentPath)}
            disabled={!parentPath || loading}
          >
            ⬆ {TEXT.button.upLevel}
          </Button>
        </div>
      </div>

      {clipboard && (
        <div className="flex items-center justify-between gap-3 px-6 py-2 bg-primary-soft border-b border-primary-border text-xs text-primary-strong">
          <span className="truncate">
            ✂️ <strong>{clipboard.name}</strong> listo para pegar — abre una
            carpeta y usa «Pegar» (click derecho en el fondo)
          </span>
          <Button
            variant="primaryLink"
            size="none"
            onClick={() => setClipboard(null)}
            className="shrink-0"
          >
            Cancelar
          </Button>
        </div>
      )}

      <div className="flex-1 overflow-auto px-6 py-4">
        {error ? (
          <ErrorState message={error} onRetry={() => load(path)} />
        ) : (
          <div
            className="rounded-xl border border-border bg-surface overflow-hidden"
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
            <div className="grid grid-cols-[1fr_110px_150px_40px] gap-4 px-4 py-2.5 border-b border-border">
              <SectionLabel as="span">{TEXT.label.name}</SectionLabel>
              <SectionLabel as="span">{TEXT.label.size}</SectionLabel>
              <SectionLabel as="span">{TEXT.label.modified}</SectionLabel>
              <span></span>
            </div>

            {filteredEntries.length === 0 && !loading && (
              <EmptyState>
                {search
                  ? `Sin resultados para "${search}"`
                  : entries.length > 0
                  ? TEXT.message.noMatchingElements
                  : TEXT.message.emptyFolder}
              </EmptyState>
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

      <Dialog
        open={creating}
        title={TEXT.modal.newFolder}
        onSubmit={handleCreate}
        error={createError}
        actions={
          <>
            <Button
              variant="ghost"
              size="md"
              pill
              onClick={handleCancelCreate}
            >
              {TEXT.button.cancel}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              pill
              disabled={!folderName.trim()}
            >
              {TEXT.button.create}
            </Button>
          </>
        }
      >
        <Input
          ref={folderInputRef}
          autoFocus
          value={folderName}
          onChange={(e) => {
            setFolderName(e.target.value);
            setCreateError(null);
          }}
          placeholder={TEXT.placeholder.folderName}
        />
      </Dialog>

      <Dialog
        open={uploading}
        title={TEXT.modal.uploadFile}
        error={uploadError}
        actions={
          <>
            <Button
              variant="ghost"
              size="md"
              pill
              onClick={handleCancelUpload}
            >
              {TEXT.button.cancel}
            </Button>
            <Button
              variant="primary"
              size="md"
              pill
              onClick={handleUpload}
              disabled={!selectedFile}
            >
              {TEXT.button.upload}
            </Button>
          </>
        }
      >
        <Input
          ref={fileInputRef}
          variant="file"
          type="file"
          multiple
          onChange={handleFileChange}
        />
        {selectedFile && (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-muted truncate" title={selectedFile.name}>
              📄 {selectedFile.name} ({formatBytes(selectedFile.size)})
            </p>
          </div>
        )}
      </Dialog>

      <Dialog
        open={!!renaming}
        title={TEXT.modal.rename}
        onSubmit={handleRename}
        error={renameError}
        actions={
          <>
            <Button
              variant="ghost"
              size="md"
              pill
              onClick={handleCancelRename}
            >
              {TEXT.button.cancel}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              pill
              disabled={!renameName.trim()}
            >
              {TEXT.button.rename}
            </Button>
          </>
        }
      >
        <Input
          ref={renameInputRef}
          autoFocus
          value={renameName}
          onChange={(e) => {
            setRenameName(e.target.value);
            setRenameError(null);
          }}
        />
      </Dialog>

      <Dialog
        open={!!deleting}
        title={deleting ? TEXT.modal.confirmDelete(deleting.name) : ""}
        titleClassName="mb-2"
        actions={
          <>
            <Button
              variant="ghost"
              size="md"
              pill
              onClick={handleCancelDelete}
            >
              {TEXT.button.cancel}
            </Button>
            <Button variant="danger" size="md" pill onClick={handleDelete}>
              {TEXT.button.delete}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">{TEXT.message.cannotUndo}</p>
      </Dialog>

      {dragOverFiles && (
        <div className="absolute inset-3 z-70 pointer-events-none flex items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-primary-soft/95 backdrop-blur-sm">
          <div className="text-center">
            <span className="block text-4xl mb-2">📤</span>
            <p className="text-sm font-medium text-primary-strong">
              {TEXT.message.dropFiles}
            </p>
          </div>
        </div>
      )}

      {uploadJobs.length > 0 && (
        <div className="fixed right-4 top-4 z-80 w-[min(360px,calc(100vw-2rem))] space-y-2">
          <div className="flex items-center justify-between px-1 text-xs font-medium text-muted">
            <span>{TEXT.message.uploads}</span>
            <Button
              variant="ghost"
              size="none"
              className="text-xs"
              onClick={() => setUploadJobs((jobs) => jobs.filter((job) => job.status === "uploading"))}
            >
              {TEXT.message.clearUploads}
            </Button>
          </div>
          {uploadJobs.map((job) => (
            <div key={job.id} className="rounded-xl border border-border bg-surface/95 p-3 shadow-2xl backdrop-blur">
              <div className="flex items-center gap-3">
                <span className="text-lg">{job.status === "completed" ? "✅" : job.status === "failed" ? "⚠️" : "📤"}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-foreground" title={job.name}>{job.name}</p>
                  <p className="mt-0.5 text-[10px] text-muted">
                    {job.status === "completed"
                      ? TEXT.message.uploadComplete
                      : job.status === "failed"
                        ? job.error || TEXT.message.uploadFailed
                        : `${job.progress}% · ${formatBytes(job.loaded)} / ${formatBytes(job.size)}`}
                  </p>
                </div>
              </div>
              {job.status === "uploading" && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-active">
                  <div className="h-full rounded-full bg-primary-solid transition-all duration-200" style={{ width: `${job.progress}%` }} />
                </div>
              )}
            </div>
          ))}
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
