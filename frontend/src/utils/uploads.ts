import { createDirectory, listFiles, uploadFile } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { joinPath } from "@/utils/paths";

export interface UploadFile {
  file: File;
  relativePath: string;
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

export type UploadJobUpdate = Partial<
  Pick<UploadJob, "progress" | "loaded" | "status" | "error">
>;

export function isExternalFileDrag(dataTransfer: DataTransfer) {
  const types = Array.from(dataTransfer.types);
  return (
    types.includes("Files") &&
    !types.includes("application/x-file-entry")
  );
}

export function toUploadFiles(files: File[]): UploadFile[] {
  return files.map((file) => ({ file, relativePath: file.name }));
}

export function toUploadFilesWithRelativePaths(files: File[]): UploadFile[] {
  return files.map((file) => ({
    file,
    relativePath:
      (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
      file.name,
  }));
}

export function getDroppedEntries(
  dataTransfer: DataTransfer
): FileSystemEntry[] {
  return Array.from(dataTransfer.items)
    .map((item) => {
      const directoryItem = item as DataTransferItem & {
        webkitGetAsEntry?: () => FileSystemEntry | null;
      };
      return directoryItem.webkitGetAsEntry?.() ?? null;
    })
    .filter((entry): entry is FileSystemEntry => entry !== null);
}

export function createUploadJobs(files: UploadFile[]): UploadJob[] {
  return files.map(({ file, relativePath }) => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}-${relativePath}`,
    name: relativePath,
    size: file.size,
    progress: 0,
    loaded: 0,
    status: "uploading",
  }));
}

export async function uploadFiles(
  path: string,
  files: UploadFile[],
  jobs: UploadJob[],
  onUpdate: (jobId: string, update: UploadJobUpdate) => void
): Promise<void> {
  const verifiedDirectories = new Set<string>([path]);

  for (let index = 0; index < jobs.length; index += 1) {
    const job = jobs[index];
    const { file, relativePath } = files[index];
    const segments = relativePath
      .replace(/\\/g, "/")
      .split("/")
      .filter((segment) => segment && segment !== "." && segment !== "..");

    if (segments.length === 0) {
      onUpdate(job.id, { status: "failed", error: TEXT.error.uploadFile });
      continue;
    }

    const fileName = segments.pop()!;

    try {
      const parentPath = await ensureDirectories(
        path,
        segments,
        verifiedDirectories
      );
      await uploadFile(joinPath(parentPath, fileName), file, (progress) => {
        onUpdate(job.id, {
          progress: progress.percent,
          loaded: progress.loaded,
        });
      });
      onUpdate(job.id, {
        progress: 100,
        loaded: job.size,
        status: "completed",
      });
    } catch (err) {
      onUpdate(job.id, {
        status: "failed",
        error: err instanceof Error ? err.message : TEXT.error.uploadFile,
      });
    }
  }
}

async function ensureDirectories(
  path: string,
  segments: string[],
  verified: Set<string>
): Promise<string> {
  let parentPath = path;

  for (const directoryName of segments) {
    const nextPath = joinPath(parentPath, directoryName);
    if (!verified.has(nextPath)) {
      const current = await listFiles(parentPath);
      const existing = current.entries.find(
        (entry) => entry.name === directoryName
      );
      if (existing && !existing.is_dir) {
        throw new Error(`${directoryName} is not a directory`);
      }
      if (!existing) await createDirectory(nextPath);
      verified.add(nextPath);
    }
    parentPath = nextPath;
  }

  return parentPath;
}

export async function collectDroppedEntries(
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
