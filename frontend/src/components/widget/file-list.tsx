"use client";

import { useEffect, useMemo, useRef } from "react";
import { FileEntry } from "@/utils/api";
import { FileItem } from "@/components/ui/files";
import FileToolbar from "@/components/widget/file-toolbar";
import { EmptyState } from "@/components/ui/feedback";
import { ErrorState } from "@/components/ui/feedback";
import { FileListSkeleton } from "@/components/ui/files";
import { getMediaType } from "@/utils/media";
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
import { useFileSort, type FileSortField } from "@/hooks/use-file-sort";
import FileSortHeader from "@/components/widget/file-sort-header";
import FileListHeader from "@/components/widget/file-list-header";
import FileClipboardBanner from "@/components/widget/file-clipboard-banner";
import FileContextMenu from "@/components/widget/file-context-menu";
import FileUploadPanel from "@/components/widget/file-upload-panel";
import FileSelectionBar from "@/components/widget/file-selection-bar";
import { useFileSelection } from "@/hooks/use-file-selection";
import {
  DeleteDialog,
  NameDialog,
  RenameDialog,
  UploadDialog,
} from "@/components/widget/file-dialogs";

interface FileListProps {
  path: string;
  onNavigate: (path: string) => void;
  onFileSelect: (entry: FileEntry, mediaEntries: FileEntry[]) => void;
}

const SORT_FIELDS: { field: FileSortField; label: string }[] = [
  { field: "name", label: TEXT.label.name },
  { field: "size", label: TEXT.label.size },
  { field: "date", label: TEXT.label.modified },
];

export default function FileList({
  path,
  onNavigate,
  onFileSelect,
}: FileListProps) {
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
  const navigableMedia = useMemo(
    () =>
      filteredEntries.filter((entry) => {
        const type = getMediaType(entry.name);
        return (
          !entry.is_dir &&
          (type === "image" || type === "video" || type === "audio")
        );
      }),
    [filteredEntries]
  );
  const {
    selectionMode,
    changeSelectionMode,
    selectedPaths,
    selectedEntries,
    lasso,
    surfaceRef,
    handleItemClick,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    shouldSuppressClick,
    clearSelection,
  } = useFileSelection({ path, entries });
  const openEntry = (entry: FileEntry) => {
    if (entry.is_dir) onNavigate(entry.path);
    else onFileSelect(entry, navigableMedia);
  };
  const {
    clipboard,
    setClipboard,
    handleDropEntries,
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
    creatingDoc,
    docName,
    setDocName,
    docError,
    setDocError,
    docInputRef,
    openCreateDoc,
    handleCreateDoc,
    handleCancelCreateDoc,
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
  } = useFileActions({
    path,
    reload,
    onError: setError,
    onCreatedFile: (entry) => onFileSelect(entry, navigableMedia),
  });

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

  const cutEntries = (targets: FileEntry[]) => {
    setClipboard(targets);
    clearSelection();
  };

  const confirmDelete = async () => {
    if (await handleDelete()) clearSelection();
  };

  const dropEntriesOnFolder = (sources: FileEntry[], target: FileEntry) => {
    if (sources.some((source) => selectedPaths.has(source.path))) {
      clearSelection();
    }
    handleDropEntries(sources, target);
  };

  const dropOnPath = (sources: FileEntry[], targetPath: string) => {
    if (sources.some((source) => selectedPaths.has(source.path))) {
      clearSelection();
    }
    handleDropOnPath(sources, targetPath);
  };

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
      <FileToolbar
        search={search}
        onSearchChange={setSearch}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        showHidden={showHidden}
        onShowHiddenChange={setShowHidden}
        typeFilter={typeFilter}
        onTypeFilterChange={setTypeFilter}
        selectionMode={selectionMode}
        onToggleSelectionMode={() => changeSelectionMode(!selectionMode)}
        onNewFolder={openCreate}
        onNewDocument={openCreateDoc}
        onUploadFile={openUploadDialog}
        onUploadFolder={openFolderDialog}
      />

      <FileListHeader
        breadcrumbs={breadcrumbs}
        total={total}
        loading={loading}
        onNavigate={onNavigate}
        onDropOnPath={dropOnPath}
      />

      {clipboard && clipboard.length > 0 && (
        <FileClipboardBanner
          entries={clipboard}
          onCancel={() => setClipboard(null)}
        />
      )}

      {selectedEntries.length > 0 && (
        <FileSelectionBar
          count={selectedEntries.length}
          onCut={() => cutEntries(selectedEntries)}
          onDelete={() => handleStartDelete(selectedEntries)}
          onClear={clearSelection}
        />
      )}

      <div
        ref={scrollContainerRef}
        className={`flex-1 overflow-auto ${viewMode === "grid" ? "px-6" : ""} py-4`}
      >
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : (
          <div
            ref={surfaceRef}
            className={`relative min-h-full overflow-hidden ${lasso ? "select-none" : ""}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onContextMenu={(event) => {
              event.preventDefault();
              openBackgroundMenu(event.clientX, event.clientY);
            }}
            onClick={(event) => {
              if (shouldSuppressClick()) return;
              if (event.target === event.currentTarget) {
                clearSelection();
                openBackgroundMenu(event.clientX, event.clientY);
              }
            }}
          >
            {viewMode === "list" && (
              <div className="hidden md:grid md:grid-cols-[1fr_110px_190px_40px] gap-4 px-4 py-2.5 border-b border-border-subtle">
                {SORT_FIELDS.map(({ field, label }) => (
                  <FileSortHeader
                    key={field}
                    field={field}
                    label={label}
                    activeField={sort.field}
                    direction={sort.direction}
                    onSort={toggleSort}
                  />
                ))}
                <span></span>
              </div>
            )}

            <div
              className={`flex flex-wrap items-center gap-1 border-b border-border-subtle px-4 py-2 ${
                viewMode === "list" ? "md:hidden" : ""
              }`}
            >
              <span className="mr-1 text-[11px] text-muted">
                {TEXT.label.sortBy}
              </span>
              {SORT_FIELDS.map(({ field, label }) => (
                <FileSortHeader
                  key={field}
                  field={field}
                  label={label}
                  activeField={sort.field}
                  direction={sort.direction}
                  onSort={toggleSort}
                />
              ))}
            </div>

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
                  onOpen={openEntry}
                  onClickEntry={(item, event) => {
                    if (handleItemClick(item, event)) return;
                    openEntry(item);
                  }}
                  onRequestMenu={openEntryMenu}
                  onDropEntries={dropEntriesOnFolder}
                  isCut={clipboard?.some((item) => item.path === entry.path)}
                  isSelected={selectedPaths.has(entry.path)}
                  selectionMode={selectionMode}
                  selectedEntries={selectedEntries}
                />
              ))}
            </div>

            {lasso && (
              <div
                className="pointer-events-none absolute z-30 border border-primary bg-primary/10"
                style={{
                  left: lasso.left,
                  top: lasso.top,
                  width: lasso.width,
                  height: lasso.height,
                }}
              />
            )}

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

      <NameDialog
        open={creating}
        title={TEXT.modal.newFolder}
        placeholder={TEXT.placeholder.folderName}
        name={folderName}
        error={createError}
        inputRef={folderInputRef}
        onNameChange={(value) => {
          setFolderName(value);
          setCreateError(null);
        }}
        onSubmit={handleCreate}
        onCancel={handleCancelCreate}
      />

      <NameDialog
        open={creatingDoc}
        title={TEXT.modal.newDocument}
        placeholder={TEXT.placeholder.documentName}
        name={docName}
        error={docError}
        inputRef={docInputRef}
        onNameChange={(value) => {
          setDocName(value);
          setDocError(null);
        }}
        onSubmit={handleCreateDoc}
        onCancel={handleCancelCreateDoc}
      />

      <UploadDialog
        open={uploading}
        error={uploadError}
        files={selectedFiles}
        inputRef={fileInputRef}
        onFilesChange={handleFileChange}
        onSubmit={handleUpload}
        onCancel={handleCancelUpload}
      />

      <RenameDialog
        entry={renaming}
        name={renameName}
        error={renameError}
        inputRef={renameInputRef}
        onNameChange={(value) => {
          setRenameName(value);
          setRenameError(null);
        }}
        onSubmit={handleRename}
        onCancel={handleCancelRename}
      />

      <DeleteDialog
        entries={deleting}
        onConfirm={() => {
          void confirmDelete();
        }}
        onCancel={handleCancelDelete}
      />

      <FileUploadPanel
        dragOverFiles={dragOverFiles}
        preparingDrop={preparingDrop}
        jobs={uploadJobs}
        onClearFinished={clearFinishedUploads}
      />

      <FileContextMenu
        menu={menu}
        clipboard={clipboard}
        selectedEntries={selectedEntries}
        onCut={cutEntries}
        onRename={handleStartRename}
        onDelete={handleStartDelete}
        onPaste={() => {
          void handlePaste();
        }}
        onNewFolder={openCreate}
        onNewDocument={openCreateDoc}
        onUploadFile={openUploadDialog}
        onUploadFolder={openFolderDialog}
        onClose={closeMenu}
      />
    </div>
  );
}
