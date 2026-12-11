"use client";

import { useEffect, useRef, useState } from "react";
import {
  createDirectory,
  createFile,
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
  onCreatedFile?: (entry: FileEntry) => void;
}

export function useFileActions({
  path,
  reload,
  onError,
  onCreatedFile,
}: UseFileActionsOptions) {
  const [creating, setCreating] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [creatingDoc, setCreatingDoc] = useState(false);
  const [docName, setDocName] = useState("");
  const [docError, setDocError] = useState<string | null>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const [renaming, setRenaming] = useState<FileEntry | null>(null);
  const [renameName, setRenameName] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const [deleting, setDeleting] = useState<FileEntry[] | null>(null);

  useEffect(() => {
    if (creating) folderInputRef.current?.focus();
    if (creatingDoc) docInputRef.current?.focus();
    if (renaming) renameInputRef.current?.focus();
  }, [creating, creatingDoc, renaming]);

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

  const openCreateDoc = () => {
    setDocError(null);
    setDocName((current) => current || TEXT.files.defaultDocumentName);
    setCreatingDoc(true);
  };

  const handleCreateDoc = async (event: React.FormEvent) => {
    event.preventDefault();
    setDocError(null);
    const name = docName.trim();
    if (!name) {
      setDocError(TEXT.files.errors.emptyName);
      return;
    }
    if (/[\\/:*?"<>|]/.test(name)) {
      setDocError(TEXT.files.errors.invalidName);
      return;
    }

    const fullPath = joinPath(path, name);

    try {
      await createFile(fullPath);
      setDocName("");
      setCreatingDoc(false);
      await reload();
      onCreatedFile?.({
        name,
        path: fullPath,
        is_dir: false,
        size: 0,
        modified: Math.floor(Date.now() / 1000),
        thumbnail_type: null,
      });
    } catch (err) {
      setDocError(
        err instanceof Error ? err.message : TEXT.files.errors.createDocument
      );
    }
  };

  const handleCancelCreateDoc = () => {
    setDocName("");
    setDocError(null);
    setCreatingDoc(false);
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

  const openDelete = (entries: FileEntry[]) => {
    setDeleting(entries);
  };

  const handleDelete = async (): Promise<boolean> => {
    if (!deleting || deleting.length === 0) return false;

    const targets = deleting;
    setDeleting(null);

    try {
      for (const entry of targets) {
        await deleteFile(entry.path, entry.is_dir);
      }
      await reload();
      return true;
    } catch (err) {
      onError(
        err instanceof Error ? err.message : TEXT.error.deleteElement
      );
      await reload();
      return false;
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
    creatingDoc,
    docName,
    setDocName,
    docError,
    setDocError,
    docInputRef,
    openCreateDoc,
    handleCreateDoc,
    handleCancelCreateDoc,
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
