"use client";

import { useEffect, useRef, useState } from "react";
import { TEXT } from "@/config/texts";
import {
  collectDroppedEntries,
  createUploadJobs,
  getDroppedEntries,
  isExternalFileDrag,
  toUploadFiles,
  toUploadFilesWithRelativePaths,
  uploadFiles,
  type UploadFile,
  type UploadJob,
  type UploadJobUpdate,
} from "@/utils/uploads";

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

  const updateJob = (jobId: string, update: UploadJobUpdate) => {
    setUploadJobs((current) =>
      current.map((job) => (job.id === jobId ? { ...job, ...update } : job))
    );
  };

  const startUpload = async (files: UploadFile[]) => {
    if (files.length === 0) return;

    const jobs = createUploadJobs(files);
    setUploadJobs((current) => [...current, ...jobs]);

    await uploadFiles(path, files, jobs, updateJob);
    setUploading(false);
    await reload();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedFiles(Array.from(event.target.files ?? []));
    setUploadError(null);
  };

  const handleFolderChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = toUploadFilesWithRelativePaths(
      Array.from(event.target.files ?? [])
    );
    setFolderPickerOpen(false);
    event.target.value = "";
    if (files.length > 0) void startUpload(files);
  };

  const handleUpload = () => {
    if (selectedFiles.length === 0) return;
    const files = toUploadFiles(selectedFiles);
    setSelectedFiles([]);
    setUploading(false);
    void startUpload(files);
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

    const entries = getDroppedEntries(event.dataTransfer);
    if (entries.length > 0) {
      setPreparingDrop(true);
      void collectDroppedEntries(entries)
        .then((files) => startUpload(files))
        .catch((err: unknown) => {
          onError(err instanceof Error ? err.message : TEXT.error.uploadFile);
        })
        .finally(() => setPreparingDrop(false));
      return;
    }

    const files = toUploadFiles(Array.from(event.dataTransfer.files));
    if (files.length > 0) void startUpload(files);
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
