"use client";

import { useState } from "react";
import { FileEntry } from "@/utils/api";
import { TEXT } from "@/config/texts";

interface BreadcrumbItem {
  name: string;
  path: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  onSelect: (path: string) => void;
  onDropOnPath?: (source: FileEntry, path: string) => void;
}

export default function Breadcrumb({
  items,
  onSelect,
  onDropOnPath,
}: BreadcrumbProps) {
  const [dropPath, setDropPath] = useState<string | null>(null);

  const handleDragOver = (e: React.DragEvent, path: string) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    setDropPath(path);
  };

  const handleDragLeave = () => {
    setDropPath(null);
  };

  const handleDrop = (e: React.DragEvent, path: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropPath(null);

    const raw = e.dataTransfer.getData("application/x-file-entry");
    if (!raw) return;

    try {
      const source = JSON.parse(raw) as FileEntry;
      onDropOnPath?.(source, path);
    } catch { }
  };

  const dropClasses = (path: string) =>
    dropPath === path
      ? "ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-900/30"
      : "";

  return (
    <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar text-sm">
      <button
        onClick={() => onSelect("/")}
        onDragOver={(e) => handleDragOver(e, "/")}
        onDragLeave={handleDragLeave}
        onDrop={(e) => handleDrop(e, "/")}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors shrink-0 ${dropClasses(
          "/"
        )}`}
      >
        <span className="text-[11px]">🏠</span>
        <span className="font-medium">{TEXT.sidebar.drive}</span>
      </button>

      {items.map((item, i) => {
        const isLast = i === items.length - 1;
        return (
          <div key={item.path} className="flex items-center gap-0.5 shrink-0">
            <span className="text-zinc-300 dark:text-zinc-600 text-xs">/</span>
            {isLast ? (
              <span
                onDragOver={(e) => handleDragOver(e, item.path)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, item.path)}
                className={`px-2.5 py-1 text-zinc-800 dark:text-zinc-200 font-medium truncate max-w-60 rounded-full ${dropClasses(
                  item.path
                )}`}
              >
                {item.name}
              </span>
            ) : (
              <button
                onClick={() => onSelect(item.path)}
                onDragOver={(e) => handleDragOver(e, item.path)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, item.path)}
                className={`px-2.5 py-1 rounded-full text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors truncate max-w-50 ${dropClasses(
                  item.path
                )}`}
              >
                {item.name}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
