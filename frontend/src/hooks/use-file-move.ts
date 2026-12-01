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

export function useFileMove({ path, reload, onError }: UseFileMoveOptions) {
  const [clipboard, setClipboard] = useState<FileEntry | null>(null);

  const moveEntryTo = async (
    source: FileEntry,
    targetDirPath: string
  ): Promise<boolean> => {
    if (getParentPath(source.path) === targetDirPath) return false;
    if (source.is_dir && isSameOrInside(targetDirPath, source.path)) {
      return false;
    }

    try {
      await renameFile(source.path, joinPath(targetDirPath, source.name));
      await reload();
      return true;
    } catch (err) {
      onError(err instanceof Error ? err.message : TEXT.error.moveElement);
      return false;
    }
  };

  const handleDropEntry = (source: FileEntry, target: FileEntry) => {
    if (!target.is_dir) return;
    void moveEntryTo(source, target.path);
  };

  const handleDropOnPath = (source: FileEntry, targetPath: string) => {
    void moveEntryTo(source, targetPath);
  };

  const handlePaste = async () => {
    if (!clipboard) return;
    const moved = await moveEntryTo(clipboard, path);
    if (moved) setClipboard(null);
  };

  return {
    clipboard,
    setClipboard,
    handleDropEntry,
    handleDropOnPath,
    handlePaste,
  };
}
