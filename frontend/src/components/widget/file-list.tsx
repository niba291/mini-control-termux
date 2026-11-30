"use client";

import { useEffect, useState } from "react";
import { FileEntry, ListResponse, listFiles } from "@/utils/api";
import FileItem from "@/components/ui/file-item";

interface FileListProps {
  initialPath?: string;
  onFileSelect?: (entry: FileEntry) => void;
}

export default function FileList({ initialPath, onFileSelect }: FileListProps) {
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [currentPath, setCurrentPath] = useState<string>("/");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (path?: string) => {
    setLoading(true);
    setError(null);
    try {
      const data: ListResponse = await listFiles(path);
      setEntries(data.entries);
      setCurrentPath(data.path);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al cargar los archivos"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void load(initialPath);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [initialPath]);

  const handleEnter = (entry: FileEntry) => {
    load(entry.path);
  };

  const handleSelect = (entry: FileEntry) => {
    onFileSelect?.(entry);
  };

  if (error) {
    return (
      <div className="p-6 text-center text-red-500 dark:text-red-400">
        <p className="font-medium">{error}</p>
        <button
          onClick={() => load()}
          className="mt-3 text-xs underline underline-offset-4 hover:text-red-700 dark:hover:text-red-300"
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 flex items-center justify-between">
        <span
          className="font-mono text-sm text-zinc-600 dark:text-zinc-400 truncate"
          title={currentPath}
        >
          {currentPath}
        </span>
        {loading && (
          <span className="text-[10px] text-zinc-500 animate-pulse">
            cargando…
          </span>
        )}
      </div>
      <div className="flex-1 overflow-y-auto">
        {entries.length === 0 && !loading && !error && (
          <div className="px-4 py-12 text-center text-zinc-400 text-sm">
            Sin elementos
          </div>
        )}
        {entries.map((entry) => (
          <FileItem
            key={entry.path}
            entry={entry}
            onEnter={handleEnter}
            onSelect={handleSelect}
          />
        ))}
      </div>
    </div>
  );
}
