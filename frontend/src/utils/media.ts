import { ENV } from "@/config/env";

const IMAGE_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".svg",
  ".bmp",
  ".ico",
  ".tiff",
]);

const VIDEO_EXTENSIONS = new Set([
  ".mp4",
  ".webm",
  ".ogg",
  ".mov",
  ".avi",
  ".mkv",
  ".m4v",
]);

const AUDIO_EXTENSIONS = new Set([
  ".mp3",
  ".wav",
  ".flac",
  ".aac",
  ".m4a",
  ".opus",
]);

const CODE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".json",
  ".rs",
  ".py",
  ".go",
  ".c",
  ".cpp",
  ".h",
  ".java",
  ".sh",
  ".css",
  ".html",
  ".md",
  ".toml",
  ".yml",
  ".yaml",
  ".xml",
]);

const DOCUMENT_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".txt",
  ".rtf",
  ".odt",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".csv",
]);

export type FileTypeFilter =
  | "all"
  | "folder"
  | "image"
  | "video"
  | "audio"
  | "code"
  | "document"
  | "other";

export type MediaType = "image" | "video" | "audio" | "pdf" | "code" | "none";

function getExtension(filename: string) {
  const index = filename.lastIndexOf(".");
  return index === -1 ? "" : filename.slice(index).toLowerCase();
}

export function getMediaType(filename: string): MediaType {
  const ext = getExtension(filename);
  if (IMAGE_EXTENSIONS.has(ext)) return "image";
  if (VIDEO_EXTENSIONS.has(ext)) return "video";
  if (AUDIO_EXTENSIONS.has(ext)) return "audio";
  if (ext === ".pdf") return "pdf";
  if (CODE_EXTENSIONS.has(ext)) return "code";
  return "none";
}

export function matchesTypeFilter(
  filename: string,
  isDir: boolean,
  filter: FileTypeFilter
): boolean {
  if (filter === "all") return true;
  if (filter === "folder") return isDir;
  if (isDir) return false;

  const type = getMediaType(filename);
  if (filter === "image") return type === "image";
  if (filter === "video") return type === "video";
  if (filter === "audio") return type === "audio";
  if (filter === "code") return type === "code";

  const isDocument = DOCUMENT_EXTENSIONS.has(getExtension(filename));
  if (filter === "document") return isDocument;

  return type === "none" && !isDocument;
}

export function isImage(filename: string) {
  return getMediaType(filename) === "image";
}

export function isVideo(filename: string) {
  return getMediaType(filename) === "video";
}

export function getFileIcon(filename: string, isDir: boolean): string {
  if (isDir) return "📁";
  const type = getMediaType(filename);
  if (type === "image") return "🖼️";
  if (type === "video") return "🎬";
  if (type === "audio") return "🎵";
  if (type === "pdf") return "📕";
  if (type === "code") return "📜";
  const ext = getExtension(filename);
  if (ext === ".pdf") return "📕";
  if ([".zip", ".rar", ".7z", ".tar", ".gz"].includes(ext)) return "🗜️";
  return "📄";
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const value = bytes / Math.pow(1024, exponent);
  return `${value.toFixed(exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

export function formatDate(timestamp: number | null): string {
  if (!timestamp) return "—";
  const date = new Date(timestamp * 1000);
  return date.toLocaleString(ENV.locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
}
