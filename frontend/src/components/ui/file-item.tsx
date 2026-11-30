import { useState } from "react";
import { FileEntry } from "@/utils/api";

interface FileItemProps {
  entry: FileEntry;
  onEnter?: (entry: FileEntry) => void;
  onSelect?: (entry: FileEntry) => void;
  onRename?: (entry: FileEntry) => void;
  onDelete?: (entry: FileEntry) => void;
  onDownload?: (entry: FileEntry) => void;
}

export default function FileItem({
  entry,
  onEnter,
  onSelect,
  onRename,
  onDelete,
  onDownload,
}: FileItemProps) {
  const isDir = entry.is_dir;
  const [menuOpen, setMenuOpen] = useState(false);

  const handleClick = () => {
    setMenuOpen(false);
    if (isDir) {
      onEnter?.(entry);
    } else {
      onSelect?.(entry);
    }
  };

  const handleMenu = (action: "rename" | "delete" | "download") => {
    setMenuOpen(false);
    if (action === "rename") {
      onRename?.(entry);
    } else if (action === "delete") {
      onDelete?.(entry);
    } else {
      onDownload?.(entry);
    }
  };

  return (
    <div
      className="flex items-center justify-between px-3 py-2 text-sm border-b border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900/50 cursor-pointer rounded-md transition-colors group"
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          handleClick();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={entry.name}
    >
      <div className="flex items-center gap-3 min-w-0">
        {isDir ? (
          <span className="text-blue-600 dark:text-blue-400 select-none">📁</span>
        ) : (
          <span className="text-zinc-400 select-none">📄</span>
        )}
        <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
          {entry.name}
        </span>
      </div>
      {!isDir && (
        <span className="text-xs text-zinc-500 dark:text-zinc-500">
          {(entry.size / 1024).toFixed(1)} KB
        </span>
      )}

      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((open) => !open);
          }}
          className="p-1.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
          aria-label="Más acciones"
        >
          <span className="text-xs">⋮</span>
        </button>

        {menuOpen && (
          <div className="absolute right-0 mt-2 w-32 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg py-1 z-20">
            {onRename && (
              <button
                onClick={() => handleMenu("rename")}
                className="w-full text-left px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                ✏️ Renombrar
              </button>
            )}
            {onDelete && (
              <button
                onClick={() => handleMenu("delete")}
                className="w-full text-left px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
              >
                🗑️ Eliminar
              </button>
            )}
            {onDownload && !isDir && (
              <button
                onClick={() => handleMenu("download")}
                className="w-full text-left px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                ⬇️ Descargar
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
