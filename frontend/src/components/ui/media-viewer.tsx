"use client";

import { API_BASE_URL, downloadFile } from "@/utils/api";
import { getMediaType } from "@/utils/media";

interface MediaViewerProps {
  entry: { name: string; path: string };
  onClose: () => void;
}

export default function MediaViewer({ entry, onClose }: MediaViewerProps) {
  const type = getMediaType(entry.name);
  const url = `${API_BASE_URL}/api/files/content?path=${encodeURIComponent(
    entry.path
  )}`;

  return (
    <div className="flex flex-col h-full border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 overflow-hidden shadow-sm flex-1">
      <header className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={`text-zinc-400 select-none ${
              type === "video" ? "" : "text-gray-400"
            }`}
          >
            {type === "video" ? "🎬" : "🖼️"}
          </span>
          <span
            className="font-mono text-sm text-zinc-800 dark:text-zinc-200 truncate"
            title={entry.path}
          >
            {entry.name}
          </span>
        </div>
        <button
          onClick={onClose}
          className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
        >
          Cerrar
        </button>
      </header>

      <div className="flex-1 bg-black flex items-center justify-center p-4 overflow-auto">
        {type === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={entry.name}
            className="max-w-full max-h-full object-contain rounded-md border border-zinc-800/50 bg-zinc-900/30"
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              target.style.display = "none";
            }}
          />
        ) : (
          <video
            controls
            src={url}
            className="max-w-full max-h-full rounded-md text-white"
          />
        )}
      </div>

      <footer className="px-4 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 flex justify-between items-center text-xs">
        <span className="font-mono text-zinc-500 capitalize">{type}</span>
        <button
          onClick={() => window.open(url, "_blank")}
          className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white underline underline-offset-4"
        >
          Abrir en nueva pestaña
        </button>
        <button
          onClick={() => {
            downloadFile(entry.path, entry.name);
          }}
          className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white underline underline-offset-4 ml-2"
        >
          ⬇ Descargar
        </button>
      </footer>
    </div>
  );
}
