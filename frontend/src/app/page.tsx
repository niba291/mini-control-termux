"use client";

import { useState } from "react";
import { FileEntry } from "@/utils/api";
import FileList from "@/components/widget/file-list";
import FileEditor from "@/components/ui/file-editor";
import MediaViewer from "@/components/ui/media-viewer";
import Terminal from "@/components/ui/terminal";

export default function Home() {
  const [selectedFile, setSelectedFile] = useState<FileEntry | null>(null);
  const [terminalOpen, setTerminalOpen] = useState(false);

  const mediaType = selectedFile
    ? (() => {
        const name = selectedFile.name;
        const ext = name.slice(name.lastIndexOf(".")).toLowerCase();
        const images = new Set([
          ".jpg",
          ".jpeg",
          ".png",
          ".gif",
          ".webp",
          ".svg",
          ".bmp",
          ".ico",
          ".tiff",
        ]);
        const videos = new Set([
          ".mp4",
          ".webm",
          ".ogg",
          ".mov",
          ".avi",
          ".mkv",
          ".m4v",
        ]);
        if (images.has(ext)) return "image";
        if (videos.has(ext)) return "video";
        return "none";
      })()
    : "none";

  return (
    <div className="flex flex-col flex-1 p-8 max-w-6xl mx-auto h-full">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Archivos
          </h1>
          <p className="mt-1 text-zinc-500 dark:text-zinc-400 text-sm">
            Explora, lee, edita y previsualiza archivos del servidor remoto
          </p>
        </div>
        <button
          onClick={() => setTerminalOpen(!terminalOpen)}
          className="px-4 py-2 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
        >
          {terminalOpen ? "Ocultar" : "Mostrar"} terminal
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-220px)]">
        <div className="lg:col-span-6 flex flex-col h-full">
          <FileList
            onFileSelect={setSelectedFile}
            onPathChange={() => setSelectedFile(null)}
          />
        </div>

        <div className="lg:col-span-6 flex flex-col h-full">
          {selectedFile ? (
            mediaType === "image" || mediaType === "video" ? (
              <MediaViewer
                entry={selectedFile}
                onClose={() => setSelectedFile(null)}
              />
            ) : (
              <FileEditor
                entry={selectedFile}
                onClose={() => setSelectedFile(null)}
              />
            )
          ) : (
            <div className="flex-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col items-center justify-center p-8 text-center shadow-sm">
              <span className="text-zinc-400 text-4xl mb-3">📄</span>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white mb-1">
                Selecciona un archivo
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs">
                Haz clic en cualquier archivo de la lista para leerlo, editarlo
                o previsualizarlo (imágenes y videos).
              </p>
            </div>
          )}
        </div>
      </div>

      {terminalOpen && (
        <div className="mt-6 flex flex-col h-[45vh]">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Terminal
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Ejecuta comandos en el servidor remoto
            </p>
          </div>
          <Terminal cwd="/" />
        </div>
      )}
    </div>
  );
}
