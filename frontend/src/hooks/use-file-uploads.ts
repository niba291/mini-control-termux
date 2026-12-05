"use client";

import { useEffect, useRef, useState } from "react";
import { createDirectory, listFiles, uploadFile } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { joinPath } from "@/utils/paths";

function isExternalFileDrag(dataTransfer: DataTransfer) {
  const types = Array.from(dataTransfer.types);
  return (
    types.includes("Files") &&
    !types.includes("application/x-file-entry")
  );
}

export interface UploadJob {
  id: string;
  name: string;
  size: number;
  progress: number;
  loaded: number;
  status: "uploading" | "completed" | "failed";
  error?: string;
}

interface UploadFile {
  file: File;
  relativePath: string;
}

export function useFileUploads(
  path: string,
  reload: () => Promise<void>,
  onError: (message: string) => void
) {
  const [uploading, setUploading] = useState(false);
  const [folderPickerOpen, setFolderPickerOpen] = useState(false);
  const [uploadJobs, setUploadJobs] = useState<UploadJob[]>([]);
  const [preparingDrop, setPreparingDrop] = useState(false);
  const [dragOverFiles, setDragOverFiles] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const selectedFile = selectedFiles[0] ?? null;

  useEffect(() => {
    if (uploading) fileInputRef.current?.click();
  }, [uploading]);

  useEffect(() => {
    folderInputRef.current?.setAttribute("webkitdirectory", "");
  }, []);

  useEffect(() => {
    if (folderPickerOpen) folderInputRef.current?.click();
  }, [folderPickerOpen]);

  useEffect(() => {
    const resetDrag = () => setDragOverFiles(false);
    const handleDragLeave = (event: DragEvent) => {
      if (event.relatedTarget === null) setDragOverFiles(false);
    };

    window.addEventListener("dragend", resetDrag, true);
    window.addEventListener("drop", resetDrag, true);
    document.addEventListener("dragleave", handleDragLeave);

    return () => {
      window.removeEventListener("dragend", resetDrag, true);
      window.removeEventListener("drop", resetDrag, true);
      document.removeEventListener("dragleave", handleDragLeave);
    };
  }, []);

  const uploadFilesInBackground = async (files: UploadFile[]) => {
    if (files.length === 0) return;

    const jobs: UploadJob[] = files.map(({ file, relativePath }) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}-${relativePath}`,
      name: relativePath,
      size: file.size,
      progress: 0,
      loaded: 0,
      status: "uploading",
    }));
    const verifiedDirectories = new Set<string>([path]);

    for (let index = 0; index < jobs.length; index += 1) {
      const job = jobs[index];
      const { file, relativePath } = files[index];
      const segments = relativePath
        .replace(/\\/g, "/")
        .split("/")
        .filter((segment) => segment && segment !== "." && segment !== "..");
      if (segments.length === 0) {
        setUploadJobs((current) =>
          current.map((item) =>
            item.id === job.id
              ? { ...item, status: "failed", error: TEXT.error.uploadFile }
              : item
          )
        );
        continue;
      }

      const fileName = segments.pop()!;

      try {
        let parentPath = path;
        for (const directoryName of segments) {
          const nextPath = joinPath(parentPath, directoryName);
          if (!verifiedDirectories.has(nextPath)) {
            const current = await listFiles(parentPath);
            const existing = current.entries.find(
              (entry) => entry.name === directoryName
            );
            if (existing && !existing.is_dir) {
              throw new Error(`${directoryName} is not a directory`);
            }
            if (!existing) await createDirectory(nextPath);
            verifiedDirectories.add(nextPath);
          }
          parentPath = nextPath;
        }

        const targetPath = joinPath(parentPath, fileName);
        await uploadFile(targetPath, file, (progress) => {
          setUploadJobs((current) =>
            current.map((item) =>
              item.id === job.id
                ? { ...item, progress: progress.percent, loaded: progress.loaded }
                : item
            )
          );
        });

        setUploadJobs((current) =>
          current.map((item) =>
            item.id === job.id
              ? { ...item, progress: 100, loaded: item.size, status: "completed" }
              : item
          )
        );
      } catch (err) {
        setUploadJobs((current) =>
          current.map((item) =>
            item.id === job.id
              ? {
                  ...item,
                  status: "failed",
                  error:
                    err instanceof Error
                      ? err.message
                      : TEXT.error.uploadFile,
                }
              : item
          )
        );
      }
    }

    setUploading(false);
    await reload();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedFiles(Array.from(event.target.files ?? []));
    setUploadError(null);
  };

  const handleFolderChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).map((file) => ({
      file,
      relativePath:
        (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
        file.name,
    }));
    setFolderPickerOpen(false);
    event.target.value = "";
    if (files.length > 0) void uploadFilesInBackground(files);
  };

  const handleUpload = () => {
    if (selectedFiles.length === 0) return;
    const files = selectedFiles.map((file) => ({
      file,
      relativePath: file.name,
    }));
    setSelectedFiles([]);
    setUploading(false);
    void uploadFilesInBackground(files);
  };

  const handleCancelUpload = () => {
    setSelectedFiles([]);
    setUploadError(null);
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const openUploadDialog = () => {
    setUploadError(null);
    setSelectedFiles([]);
    setUploading(true);
  };

  const openFolderDialog = () => {
    setUploadError(null);
    setFolderPickerOpen(false);
    window.setTimeout(() => setFolderPickerOpen(true), 0);
  };

  const clearFinishedUploads = () => {
    setUploadJobs((jobs) => jobs.filter((job) => job.status === "uploading"));
  };

  const handleFileDragEnter = (event: React.DragEvent) => {
    if (!isExternalFileDrag(event.dataTransfer)) return;
    event.preventDefault();
    setDragOverFiles(true);
  };

  const handleFileDragLeave = (event: React.DragEvent) => {
    const next = event.relatedTarget as Node | null;
    if (!next || !event.currentTarget.contains(next)) {
      setDragOverFiles(false);
    }
  };

  const handleFileDragOver = (event: React.DragEvent) => {
    if (!isExternalFileDrag(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const handleFileDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragOverFiles(false);
    if (!isExternalFileDrag(event.dataTransfer)) return;
    const items = Array.from(event.dataTransfer.items);
    const entries = items
      .map((item) => {
        const directoryItem = item as DataTransferItem & {
          webkitGetAsEntry?: () => FileSystemEntry | null;
        };
        return directoryItem.webkitGetAsEntry?.() ?? null;
      })
      .filter((entry): entry is FileSystemEntry => entry !== null);

    if (entries.length > 0) {
      setPreparingDrop(true);
      void collectDroppedEntries(entries).then((files) =>
        files.length > 0
          ? uploadFilesInBackground(files)
          : Promise.resolve()
      ).catch((err: unknown) => {
        onError(err instanceof Error ? err.message : TEXT.error.uploadFile);
      }).finally(() => {
        setPreparingDrop(false);
      });
      return;
    }

    const files = Array.from(event.dataTransfer.files).map((file) => ({
      file,
      relativePath: file.name,
    }));
    if (files.length > 0) void uploadFilesInBackground(files);
  };

  return {
    uploading,
    uploadJobs,
    preparingDrop,
    dragOverFiles,
    selectedFile,
    selectedFiles,
    uploadError,
    fileInputRef,
    folderInputRef,
    setDragOverFiles,
    handleFileChange,
    handleFolderChange,
    handleUpload,
    handleCancelUpload,
    openUploadDialog,
    openFolderDialog,
    clearFinishedUploads,
    handleFileDragEnter,
    handleFileDragLeave,
    handleFileDragOver,
    handleFileDrop,
  };
}

async function collectDroppedEntries(
  entries: FileSystemEntry[],
  parent = ""
): Promise<UploadFile[]> {
  const files: UploadFile[] = [];

  for (const entry of entries) {
    const relativePath = parent ? `${parent}/${entry.name}` : entry.name;
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => {
        (entry as FileSystemFileEntry).file(resolve, reject);
      });
      files.push({ file, relativePath });
      continue;
    }

    if (!entry.isDirectory) continue;
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    const children: FileSystemEntry[] = [];
    while (true) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
        reader.readEntries(resolve, reject);
      });
      if (batch.length === 0) break;
      children.push(...batch);
    }
    files.push(...(await collectDroppedEntries(children, relativePath)));
  }

  return files;
}
