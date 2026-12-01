"use client";

import { useCallback, useEffect, useState } from "react";
import { FileEntry, listFiles } from "@/utils/api";
import { TEXT } from "@/config/texts";

export function useFileListing(path: string) {
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (targetPath: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await listFiles(targetPath);
      setEntries(data.entries);
    } catch (err) {
      setError(err instanceof Error ? err.message : TEXT.files.errors.load);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load(path);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [path, load]);

  const reload = useCallback(() => load(path), [load, path]);

  return { entries, loading, error, setError, reload };
}
