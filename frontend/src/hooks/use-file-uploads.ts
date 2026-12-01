"use client";

import { useEffect, useRef, useState } from "react";
import { uploadFile } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { joinPath } from "@/utils/paths";

interface UploadJob {
  id: string;
  name: string;
  size: number;
  progress: number;
  loaded: number;
  status: "uploading" | "completed" | "failed";
  error?: string;
}

export function useFileUploads(path: string, reload: () => Promise<void>) {
  const [uploading, setUploading] = useState(false);
  const [uploadJobs, setUploadJobs] = useState<UploadJob[]>([]);
  const [dragOverFiles, setDragOverFiles] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (uploading) fileInputRef.current?.click();
  }, [uploading]);

  const uploadFilesInBackground = async (files: File[]) => {
    if (files.length === 0) return;

    const jobs: UploadJob[] = files.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}-${file.name}`,
      name: file.name,
      size: file.size,
      progress: 0,
      loaded: 0,
      status: "uploading",
    }));

    for (let index = 0; index < jobs.length; index += 1) {
      const job = jobs[index];
      const file = files[index];
      const targetPath = joinPath(path, file.name);

      try {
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
        await reload();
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
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedFile(event.target.files?.[0] ?? null);
    setUploadError(null);
  };

  const handleUpload = () => {
    if (!selectedFile) return;
    const file = selectedFile;
    setSelectedFile(null);
    setUploading(false);
    void uploadFilesInBackground([file]);
  };

  const handleCancelUpload = () => {
    setSelectedFile(null);
    setUploadError(null);
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const openUploadDialog = () => {
    setUploadError(null);
    setSelectedFile(null);
    setUploading(true);
  };

  const clearFinishedUploads = () => {
    setUploadJobs((jobs) => jobs.filter((job) => job.status === "uploading"));
  };

  const handleFileDragEnter = (event: React.DragEvent) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    setDragOverFiles(true);
  };

  const handleFileDragLeave = (event: React.DragEvent) => {
    if (event.currentTarget === event.target) setDragOverFiles(false);
  };

  const handleFileDragOver = (event: React.DragEvent) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const handleFileDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragOverFiles(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) void uploadFilesInBackground(files);
  };

  return {
    uploading,
    uploadJobs,
    dragOverFiles,
    selectedFile,
    uploadError,
    fileInputRef,
    setDragOverFiles,
    handleFileChange,
    handleUpload,
    handleCancelUpload,
    openUploadDialog,
    clearFinishedUploads,
    handleFileDragEnter,
    handleFileDragLeave,
    handleFileDragOver,
    handleFileDrop,
  };
}
