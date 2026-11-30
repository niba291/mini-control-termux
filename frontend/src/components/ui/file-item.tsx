"use client";

import { useState } from "react";
import { FileEntry } from "@/utils/api";
import { formatBytes, formatDate, getFileIcon } from "@/utils/media";

interface FileItemProps {
  entry: FileEntry;
  onEnter?: (entry: FileEntry) => void;
  onSelect?: (entry: FileEntry) => void;
  onRequestMenu?: (entry: FileEntry, x: number, y: number) => void;
  onDropEntry?: (source: FileEntry, target: FileEntry) => void;
  isCut?: boolean;
}

export default function FileItem({
  entry,
  onEnter,
  onSelect,
  onRequestMenu,
  onDropEntry,
  isCut = false,
}: FileItemProps) {
  const isDir = entry.is_dir;
  const [isDragging, setIsDragging] = useState(false);
  const [isDropTarget, setIsDropTarget] = useState(false);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDir) {
      onEnter?.(entry);
    } else {
      onSelect?.(entry);
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onRequestMenu?.(entry, e.clientX, e.clientY);
  };

  const handleMenuButton = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    onRequestMenu?.(entry, rect.left, rect.bottom + 4);
  };

  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData("application/x-file-entry", JSON.stringify(entry));
    e.dataTransfer.effectAllowed = "move";
    setIsDragging(true);
  };

  const handleDragEnd = () => {
    setIsDragging(false);
    setIsDropTarget(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!isDir) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    setIsDropTarget(true);
  };

  const handleDragLeave = () => {
    if (isDir) setIsDropTarget(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    if (!isDir) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDropTarget(false);

    const raw = e.dataTransfer.getData("application/x-file-entry");
    if (!raw) return;

    try {
      const source = JSON.parse(raw) as FileEntry;
      if (source.path === entry.path) return;
      onDropEntry?.(source, entry);
    } catch { }
  };

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`grid grid-cols-[1fr_110px_150px_40px] gap-4 px-4 py-2.5 items-center border-b border-zinc-100 dark:border-zinc-800 last:border-0 hover:bg-[#f1f3f4] dark:hover:bg-zinc-800/60 cursor-pointer transition-colors group ${
        isDragging || isCut ? "opacity-50" : ""
      } ${
        isDropTarget
          ? "ring-2 ring-inset ring-blue-500 bg-blue-50 dark:bg-blue-900/20"
          : ""
      }`}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (isDir) onEnter?.(entry);
          else onSelect?.(entry);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={entry.name}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-lg leading-none select-none shrink-0">
          {getFileIcon(entry.name, isDir)}
        </span>
        <span className="truncate text-sm text-zinc-800 dark:text-zinc-200">
          {entry.name}
        </span>
      </div>

      <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
        {isDir ? "—" : formatBytes(entry.size)}
      </span>

      <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
        {formatDate(entry.modified)}
      </span>

      <div className="flex justify-center">
        <button
          onClick={handleMenuButton}
          className="p-1.5 rounded-full hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-500 dark:text-zinc-400 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
          aria-label="Más acciones"
        >
          <span className="text-sm leading-none">⋮</span>
        </button>
      </div>
    </div>
  );
}
