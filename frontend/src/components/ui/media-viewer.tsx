"use client";

import { API_BASE_URL, downloadFile } from "@/utils/api";
import { getMediaType } from "@/utils/media";
import { TEXT } from "@/config/texts";

interface MediaViewerProps {
  entry: { name: string; path: string };
  onClose: () => void;
}

export default function MediaViewer({ entry, onClose }: MediaViewerProps) {
  const type = getMediaType(entry.name);
  const contentUrl = `${API_BASE_URL}/api/files/content?path=${encodeURIComponent(
    entry.path
  )}`;

  return (
    <div className="flex flex-col h-full border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 overflow-hidden shadow-sm flex-1">
      <header className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-zinc-400 select-none">
            {type === "video" ? "🎬" : type === "audio" ? "🎵" : "🖼️"}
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
          {TEXT.common.close}
        </button>
      </header>

      <div className="flex-1 bg-black flex items-center justify-center p-4 overflow-auto">
        {type === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={contentUrl}
            alt={entry.name}
            className="max-w-full max-h-full object-contain rounded-md border border-zinc-800/50 bg-zinc-900/30"
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              target.style.display = "none";
            }}
          />
        ) : type === "audio" ? (
          <audio
            controls
            preload="metadata"
            src={contentUrl}
            className="w-full max-w-xl"
          />
        ) : (
          <video
            controls
            preload="metadata"
            src={contentUrl}
            className="max-w-full max-h-full rounded-md text-white"
          />
        )}
      </div>

      <footer className="px-4 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 flex justify-between items-center text-xs">
        <span className="font-mono text-zinc-500 capitalize">{type}</span>
        <div className="flex items-center gap-3">
          <button
            onClick={() => window.open(contentUrl, "_blank")}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white underline underline-offset-4"
          >
            {TEXT.media.openNewTab}
          </button>
          <button
            onClick={() => downloadFile(entry.path, entry.name)}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white underline underline-offset-4"
          >
            ⬇ {TEXT.common.download}
          </button>
        </div>
      </footer>
    </div>
  );
}
