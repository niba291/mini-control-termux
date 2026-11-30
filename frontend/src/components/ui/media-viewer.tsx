"use client";

import { useEffect, useState } from "react";
import { API_BASE_URL, downloadFile } from "@/utils/api";
import { getMediaType } from "@/utils/media";

interface MediaViewerProps {
  entry: { name: string; path: string };
  onClose: () => void;
}

export default function MediaViewer({ entry, onClose }: MediaViewerProps) {
  const type = getMediaType(entry.name);
  const isStreamed = type === "video" || type === "audio";
  const contentUrl = `${API_BASE_URL}/api/files/content?path=${encodeURIComponent(
    entry.path
  )}`;

  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(isStreamed);
  const [error, setError] = useState<string | null>(null);

  // Cargar el video/audio completo como blob para permitir avanzar/retroceder.
  // El backend no soporta HTTP Range, así que el <video> no puede hacer seek
  // sobre la URL remota; un blob local sí lo permite.
  useEffect(() => {
    if (!isStreamed) return;

    let cancelled = false;
    let objectUrl: string | null = null;

    setBlobUrl(null);
    setLoading(true);
    setError(null);

    fetch(contentUrl)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Error ${res.status}: ${res.statusText}`);
        }
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Error al cargar el archivo"
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [contentUrl, isStreamed]);

  const mediaSrc = isStreamed ? blobUrl : contentUrl;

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
          Cerrar
        </button>
      </header>

      <div className="flex-1 bg-black flex items-center justify-center p-4 overflow-auto">
        {error ? (
          <div className="text-center text-red-400 text-sm">
            <p>{error}</p>
            <button
              onClick={() => window.open(contentUrl, "_blank")}
              className="mt-3 text-xs underline underline-offset-4 hover:text-red-300"
            >
              Abrir directamente
            </button>
          </div>
        ) : loading ? (
          <div className="flex flex-col items-center gap-2 text-zinc-400 text-sm">
            <span className="w-6 h-6 border-2 border-zinc-600 border-t-zinc-200 rounded-full animate-spin" />
            Cargando…
          </div>
        ) : type === "image" ? (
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
          <audio controls src={mediaSrc ?? undefined} className="w-full max-w-xl" />
        ) : (
          <video
            controls
            src={mediaSrc ?? undefined}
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
            Abrir en nueva pestaña
          </button>
          <button
            onClick={() => downloadFile(entry.path, entry.name)}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white underline underline-offset-4"
          >
            ⬇ Descargar
          </button>
        </div>
      </footer>
    </div>
  );
}
