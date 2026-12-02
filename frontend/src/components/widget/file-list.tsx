"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { downloadFile, FileEntry } from "@/utils/api";
import FileItem from "@/components/ui/file-item";
import Breadcrumb from "@/components/ui/breadcrumb";
import ContextMenu, { MenuItem } from "@/components/ui/context-menu";
import ViewOptions from "@/components/widget/view-options";
import Button from "@/components/ui/button";
import Dialog from "@/components/ui/dialog";
import EmptyState from "@/components/ui/empty-state";
import ErrorState from "@/components/ui/error-state";
import FileListSkeleton from "@/components/ui/file-list-skeleton";
import Input from "@/components/ui/input";
import ListItem from "@/components/ui/list-item";
import MenuPanel from "@/components/ui/menu-panel";
import { formatBytes, getMediaType } from "@/utils/media";
import { TEXT } from "@/config/texts";
import { buildBreadcrumbs } from "@/utils/paths";
import { useFileListing } from "@/hooks/use-file-listing";
import { useFileViewOptions } from "@/hooks/use-file-view-options";
import { useFileSearch } from "@/hooks/use-file-search";
import { useFileUploads } from "@/hooks/use-file-uploads";
import { useFileActions } from "@/hooks/use-file-actions";
import { useFileMove } from "@/hooks/use-file-move";
import { useContextMenu } from "@/hooks/use-context-menu";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import {
  FileSortField,
  SortDirection,
  useFileSort,
} from "@/hooks/use-file-sort";

interface FileListProps {
  path: string;
  onNavigate: (path: string) => void;
  onFileSelect: (entry: FileEntry, mediaEntries: FileEntry[]) => void;
}

interface SortHeaderProps {
  field: FileSortField;
  label: string;
  activeField: FileSortField;
  direction: SortDirection;
  onSort: (field: FileSortField) => void;
}

function SortHeader({
  field,
  label,
  activeField,
  direction,
  onSort,
}: SortHeaderProps) {
  const isActive = field === activeField;

  return (
    <div
      role="columnheader"
      aria-sort={
        isActive ? (direction === "asc" ? "ascending" : "descending") : "none"
      }
    >
      <button
        type="button"
        className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted hover:text-foreground"
        onClick={() => onSort(field)}
        aria-label={`Ordenar por ${label}`}
      >
        {label}
        {isActive && <span aria-hidden="true">{direction === "asc" ? "↑" : "↓"}</span>}
      </button>
    </div>
  );
}

export default function FileList({ path, onNavigate, onFileSelect }: FileListProps) {
  const { sort, toggleSort } = useFileSort();
  const {
    entries,
    total,
    hasMore,
    loading,
    loadingMore,
    error,
    setError,
    reload,
    loadMore,
  } = useFileListing(path, sort);
  const {
    showHidden,
    setShowHidden,
    typeFilter,
    setTypeFilter,
    viewMode,
    setViewMode,
  } = useFileViewOptions();
  const { search, setSearch, filteredEntries } = useFileSearch({
    entries,
    path,
    showHidden,
    typeFilter,
  });
  const navigableMedia = filteredEntries.filter((entry) => {
    const type = getMediaType(entry.name);
    return (
      !entry.is_dir &&
      (type === "image" || type === "video" || type === "audio")
    );
  });
  const {
    clipboard,
    setClipboard,
    handleDropEntry,
    handleDropOnPath,
    handlePaste,
  } = useFileMove({ path, reload, onError: setError });
  const {
    menu,
    openForEntry: openEntryMenu,
    openAt: openBackgroundMenu,
    close: closeMenu,
  } = useContextMenu<FileEntry>();
  const {
    uploading,
    uploadJobs,
    preparingDrop,
    dragOverFiles,
    selectedFiles,
    uploadError,
    fileInputRef,
    folderInputRef: uploadFolderInputRef,
    handleFileChange,
    handleFolderChange,
    handleUpload,
    handleCancelUpload,
    openUploadDialog,
    openFolderDialog,
    clearFinishedUploads,
    handleFileDragEnter,
    handleFileDragLeave,
    handleFileDragOver,
    handleFileDrop,
  } = useFileUploads(path, reload, setError);
  const {
    creating,
    folderName,
    setFolderName,
    createError,
    setCreateError,
    folderInputRef,
    openCreate,
    handleCreate,
    handleCancelCreate,
    renaming,
    renameName,
    setRenameName,
    renameError,
    setRenameError,
    renameInputRef,
    openRename: handleStartRename,
    handleRename,
    handleCancelRename,
    deleting,
    openDelete: handleStartDelete,
    handleDelete,
    handleCancelDelete,
  } = useFileActions({ path, reload, onError: setError });

  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (container) container.scrollTop = 0;
  }, [path, sort]);

  useInfiniteScroll({
    containerRef: scrollContainerRef,
    enabled: hasMore && !loading && !loadingMore && !error,
    onLoadMore: loadMore,
    threshold: 0.5,
    revision: filteredEntries.length,
  });

  const breadcrumbs = useMemo(() => buildBreadcrumbs(path), [path]);
  const countLabel = TEXT.files.itemCount(total);
  const uploadTotalBytes = uploadJobs.reduce((total, job) => total + job.size, 0);
  const uploadLoadedBytes = uploadJobs.reduce(
    (total, job) => total + job.loaded,
    0
  );
  const uploadProgress = uploadTotalBytes > 0
    ? Math.min(100, Math.round((uploadLoadedBytes / uploadTotalBytes) * 100))
    : 0;
  const completedUploads = uploadJobs.filter(
    (job) => job.status === "completed"
  ).length;

  const handleDownload = (entry: FileEntry) => {
    downloadFile(entry.path, entry.name);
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
            openCreate();
          },
        },
        {
          label: TEXT.action.uploadFile,
          icon: "📤",
          onClick: () => {
            openUploadDialog();
          },
        },
        {
          label: TEXT.action.uploadFolder,
          icon: "📂",
          onClick: openFolderDialog,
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
      <input
        ref={uploadFolderInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFolderChange}
      />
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
          <div
            className="flex items-center rounded-md border border-border-control p-0.5"
            role="group"
            aria-label={TEXT.viewOptions.layout}
          >
            <button
              type="button"
              className={`flex h-8 w-8 items-center justify-center rounded text-base transition-colors ${
                viewMode === "list"
                  ? "bg-surface-active text-foreground"
                  : "text-muted hover:bg-surface-hover"
              }`}
              onClick={() => setViewMode("list")}
              aria-label={TEXT.viewOptions.listView}
              title={TEXT.viewOptions.listView}
              aria-pressed={viewMode === "list"}
            >
              ☷
            </button>
            <button
              type="button"
              className={`flex h-8 w-8 items-center justify-center rounded text-base transition-colors ${
                viewMode === "grid"
                  ? "bg-surface-active text-foreground"
                  : "text-muted hover:bg-surface-hover"
              }`}
              onClick={() => setViewMode("grid")}
              aria-label={TEXT.viewOptions.gridView}
              title={TEXT.viewOptions.gridView}
              aria-pressed={viewMode === "grid"}
            >
              ▦
            </button>
          </div>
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
                      openCreate();
                    }}
                  >
                    {TEXT.button.newFolder}
                  </ListItem>
                  <ListItem
                    size="lg"
                    leading={<span className="leading-none">📤</span>}
                    onClick={() => {
                      setNewMenuOpen(false);
                      openUploadDialog();
                    }}
                  >
                    {TEXT.button.uploadFile}
                  </ListItem>
                  <ListItem
                    size="lg"
                    leading={<span className="leading-none">📂</span>}
                    onClick={() => {
                      setNewMenuOpen(false);
                      openFolderDialog();
                    }}
                  >
                    {TEXT.button.uploadFolder}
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
            {loading && total === 0 ? (
              <span
                className="inline-block h-3 w-16 animate-pulse rounded bg-surface-active align-middle"
                aria-hidden="true"
              />
            ) : (
              countLabel
            )}
          </span>
          {loading && (
            <span className="text-[10px] text-muted animate-pulse">
              cargando…
            </span>
          )}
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

      <div ref={scrollContainerRef} className={`flex-1 overflow-auto ${viewMode === "grid" ? "px-6" : ""} py-4`}>
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : (
          <div
            className="overflow-hidden"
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
            {viewMode === "list" && (
              <div className="grid grid-cols-[1fr_110px_190px_40px] gap-4 px-4 py-2.5 border-b border-border-subtle">
                <SortHeader
                  field="name"
                  label={TEXT.label.name}
                  activeField={sort.field}
                  direction={sort.direction}
                  onSort={toggleSort}
                />
                <SortHeader
                  field="size"
                  label={TEXT.label.size}
                  activeField={sort.field}
                  direction={sort.direction}
                  onSort={toggleSort}
                />
                <SortHeader
                  field="date"
                  label={TEXT.label.modified}
                  activeField={sort.field}
                  direction={sort.direction}
                  onSort={toggleSort}
                />
                <span></span>
              </div>
            )}

            {loading && entries.length === 0 && (
              <FileListSkeleton
                viewMode={viewMode}
                rows={viewMode === "grid" ? 8 : 10}
              />
            )}

            {filteredEntries.length === 0 &&
              !loading &&
              !loadingMore &&
              !hasMore && (
                <EmptyState>
                  {search
                    ? TEXT.files.noResults(search)
                    : entries.length > 0
                      ? TEXT.files.noFilterResults
                      : TEXT.files.emptyFolder}
                </EmptyState>
              )}

            <div
              className={
                viewMode === "grid"
                  ? "grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3"
                  : undefined
              }
            >
              {filteredEntries.map((entry) => (
                <FileItem
                  key={entry.path}
                  entry={entry}
                  viewMode={viewMode}
                  onEnter={(e) => onNavigate(e.path)}
                  onSelect={(selectedEntry) =>
                    onFileSelect(selectedEntry, navigableMedia)
                  }
                  onRequestMenu={openEntryMenu}
                  onDropEntry={handleDropEntry}
                  isCut={clipboard?.path === entry.path}
                />
              ))}
            </div>

            {loadingMore && (
              <div role="status" aria-live="polite">
                <span className="sr-only">{TEXT.files.loadingMore}</span>
                <FileListSkeleton
                  viewMode={viewMode}
                  rows={viewMode === "grid" ? 3 : 4}
                  className={viewMode === "grid" ? "pt-3" : "pt-1"}
                />
              </div>
            )}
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
              disabled={selectedFiles.length === 0}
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
        {selectedFiles.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-muted truncate">
              📄 {selectedFiles.length === 1
                ? `${selectedFiles[0].name} (${formatBytes(selectedFiles[0].size)})`
                : TEXT.message.filesSelected(selectedFiles.length)}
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

      {(uploadJobs.length > 0 || preparingDrop) && (
        <div className="fixed bottom-4 left-4 z-80 max-h-[min(60vh,32rem)] w-[min(360px,calc(100vw-2rem))] space-y-2 overflow-y-auto">
          <div className="flex items-center justify-between px-1 text-xs font-medium text-muted">
            <span>{TEXT.message.uploads}</span>
            <Button
              variant="ghost"
              size="none"
              className="text-xs"
              onClick={clearFinishedUploads}
            >
              {TEXT.message.clearUploads}
            </Button>
          </div>
          {preparingDrop && uploadJobs.length === 0 && (
            <div className="rounded-xl border border-border bg-surface/95 p-3 text-xs text-muted shadow-2xl backdrop-blur">
              <span className="animate-pulse">{TEXT.message.preparingUploads}</span>
              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-active"
                role="progressbar"
                aria-label={TEXT.message.uploads}
              >
                <div className="h-full w-1/3 animate-pulse rounded-full bg-primary-solid" />
              </div>
            </div>
          )}
          {uploadJobs.length > 0 && (
            <div className="rounded-xl border border-border bg-surface/95 p-3 shadow-2xl backdrop-blur">
              <div className="mb-1.5 flex items-center justify-between gap-3 text-[10px] text-muted">
                <span>{completedUploads} / {uploadJobs.length} archivos</span>
                <span>{formatBytes(uploadLoadedBytes)} / {formatBytes(uploadTotalBytes)}</span>
              </div>
              <div
                className="h-1.5 overflow-hidden rounded-full bg-surface-active"
                role="progressbar"
                aria-label={TEXT.message.uploads}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={uploadProgress}
              >
                <div
                  className="h-full rounded-full bg-primary-solid transition-[width] duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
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
          onClose={closeMenu}
        />
      )}
    </div>
  );
}
