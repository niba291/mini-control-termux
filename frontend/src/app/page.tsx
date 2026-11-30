"use client";

import { useState } from "react";
import { FileEntry } from "@/utils/api";
import { getMediaType } from "@/utils/media";
import FileList from "@/components/widget/file-list";
import FileEditor from "@/components/ui/file-editor";
import MediaViewer from "@/components/ui/media-viewer";

export default function Home() {
  const [selectedFile, setSelectedFile] = useState<FileEntry | null>(null);

  const mediaType = selectedFile ? getMediaType(selectedFile.name) : "none";

  return (
    <div className="flex flex-col flex-1 p-8 max-w-6xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
          Archivos
        </h1>
        <p className="mt-1 text-zinc-500 dark:text-zinc-400 text-sm">
          Explora, lee, edita y previsualiza archivos del servidor remoto
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-160px)]">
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
    </div>
  );
}
