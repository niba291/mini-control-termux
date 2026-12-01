"use client";

import { useEffect, useRef, useState } from "react";
import {
  createDirectory,
  deleteFile,
  FileEntry,
  renameFile,
} from "@/utils/api";
import { TEXT } from "@/config/texts";
import { joinPath } from "@/utils/paths";

interface UseFileActionsOptions {
  path: string;
  reload: () => Promise<void>;
  onError: (message: string) => void;
}

export function useFileActions({
  path,
  reload,
  onError,
}: UseFileActionsOptions) {
  const [creating, setCreating] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [renaming, setRenaming] = useState<FileEntry | null>(null);
  const [renameName, setRenameName] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const [deleting, setDeleting] = useState<FileEntry | null>(null);

  useEffect(() => {
    if (creating) folderInputRef.current?.focus();
    if (renaming) renameInputRef.current?.focus();
  }, [creating, renaming]);

  const openCreate = () => {
    setCreateError(null);
    setCreating(true);
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreateError(null);
    const name = folderName.trim();
    if (!name) {
      setCreateError(TEXT.files.errors.emptyName);
      return;
    }
    if (/[\\/:*?"<>|]/.test(name)) {
      setCreateError(TEXT.files.errors.invalidName);
      return;
    }

    try {
      await createDirectory(joinPath(path, name));
      setFolderName("");
      setCreating(false);
      await reload();
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : TEXT.files.errors.create
      );
    }
  };

  const handleCancelCreate = () => {
    setFolderName("");
    setCreateError(null);
    setCreating(false);
  };

  const openRename = (entry: FileEntry) => {
    setRenameName(entry.name);
    setRenameError(null);
    setRenaming(entry);
  };

  const handleRename = async (event: React.FormEvent) => {
    event.preventDefault();
    setRenameError(null);
    if (!renaming) return;

    const newName = renameName.trim();
    if (!newName) {
      setRenameError(TEXT.files.errors.emptyName);
      return;
    }
    if (/[\\/:*?"<>|]/.test(newName)) {
      setRenameError(TEXT.files.errors.invalidName);
      return;
    }
    if (newName === renaming.name) {
      setRenaming(null);
      return;
    }

    try {
      await renameFile(renaming.path, joinPath(path, newName));
      setRenaming(null);
      setRenameName("");
      await reload();
    } catch (err) {
      setRenameError(
        err instanceof Error ? err.message : TEXT.files.errors.rename
      );
    }
  };

  const handleCancelRename = () => {
    setRenaming(null);
    setRenameName("");
    setRenameError(null);
  };

  const openDelete = (entry: FileEntry) => {
    setDeleting(entry);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteFile(deleting.path, deleting.is_dir);
      setDeleting(null);
      await reload();
    } catch (err) {
      setDeleting(null);
      onError(
        err instanceof Error ? err.message : TEXT.error.deleteElement
      );
    }
  };

  const handleCancelDelete = () => {
    setDeleting(null);
  };

  return {
    creating,
    folderName,
    setFolderName,
    createError,
    setCreateError,
    folderInputRef,
    openCreate,
    handleCreate,
    handleCancelCreate,
    renaming,
    renameName,
    setRenameName,
    renameError,
    setRenameError,
    renameInputRef,
    openRename,
    handleRename,
    handleCancelRename,
    deleting,
    openDelete,
    handleDelete,
    handleCancelDelete,
  };
}
