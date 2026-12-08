"use client";

import { useState } from "react";
import { FileEntry, renameFile } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { getParentPath, isSameOrInside, joinPath } from "@/utils/paths";

interface UseFileMoveOptions {
  path: string;
  reload: () => Promise<void>;
  onError: (message: string) => void;
}

export interface MoveResult {
  moved: FileEntry[];
  failed: number;
}

export function useFileMove({ path, reload, onError }: UseFileMoveOptions) {
  const [clipboard, setClipboard] = useState<FileEntry[] | null>(null);

  const moveTo = async (
    sources: FileEntry[],
    targetDirPath: string
  ): Promise<MoveResult> => {
    const moved: FileEntry[] = [];
    let failed = 0;

    for (const source of sources) {
      if (getParentPath(source.path) === targetDirPath) continue;
      if (source.is_dir && isSameOrInside(targetDirPath, source.path)) {
        failed += 1;
        continue;
      }

      try {
        await renameFile(source.path, joinPath(targetDirPath, source.name));
        moved.push(source);
      } catch {
        failed += 1;
      }
    }

    if (moved.length > 0) await reload();
    if (failed > 0) onError(TEXT.error.moveElement);

    return { moved, failed };
  };

  const handleDropEntries = (sources: FileEntry[], target: FileEntry) => {
    if (!target.is_dir) return;
    void moveTo(sources, target.path);
  };

  const handleDropOnPath = (sources: FileEntry[], targetPath: string) => {
    void moveTo(sources, targetPath);
  };

  const handlePaste = async () => {
    if (!clipboard || clipboard.length === 0) return;

    const { moved, failed } = await moveTo(clipboard, path);
    if (failed === 0) {
      setClipboard(null);
      return;
    }

    const movedPaths = new Set(moved.map((entry) => entry.path));
    const remaining = clipboard.filter((entry) => !movedPaths.has(entry.path));
    setClipboard(remaining.length > 0 ? remaining : null);
  };

  return {
    clipboard,
    setClipboard,
    handleDropEntries,
    handleDropOnPath,
    handlePaste,
  };
}
