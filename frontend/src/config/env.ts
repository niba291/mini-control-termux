import type { FileTypeFilter } from "@/utils/media";

const TYPE_FILTERS: FileTypeFilter[] = [
  "all",
  "folder",
  "image",
  "video",
  "audio",
  "code",
  "document",
  "other",
];

function readText(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

function readBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") return fallback;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on", "si", "sí"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

function readInteger(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  const parsed = Number(value);
  if (!value || !Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

function readUrl(value: string | undefined, fallback: string): string {
  return readText(value, fallback).replace(/\/+$/, "");
}

function readPath(value: string | undefined, fallback: string): string {
  const raw = readText(value, fallback).replace(/\\/g, "/");
  const normalized = `/${raw.replace(/^\/+/, "")}`.replace(/\/+/g, "/");
  return normalized.length > 1 ? normalized.replace(/\/+$/, "") : normalized;
}

function readTypeFilter(
  value: string | undefined,
  fallback: FileTypeFilter
): FileTypeFilter {
  const candidate = value?.trim().toLowerCase() as FileTypeFilter | undefined;
  return candidate && TYPE_FILTERS.includes(candidate) ? candidate : fallback;
}

function readStoragePrefix(value: string | undefined): string {
  return (
    readText(value, "mini-control")
      .replace(/[^a-zA-Z0-9:_-]/g, "-")
      .replace(/^-+|-+$/g, "") || "mini-control"
  );
}

export const ENV = {
  apiBaseUrl: readUrl(
    process.env.NEXT_PUBLIC_API_URL,
    "http://192.168.1.59:8080"
  ),
  initialPath: readPath(process.env.NEXT_PUBLIC_INITIAL_PATH, "/"),
  appTitle: readText(
    process.env.NEXT_PUBLIC_APP_TITLE,
    "Mini Control Terminal"
  ),
  appDescription: readText(
    process.env.NEXT_PUBLIC_APP_DESCRIPTION,
    "Interfaz para explorar y gestionar archivos del servidor remoto"
  ),
  appVersion: readText(process.env.NEXT_PUBLIC_APP_VERSION, "0.1"),
  locale: readText(process.env.NEXT_PUBLIC_LOCALE, "es"),
  terminalPrompt: readText(
    process.env.NEXT_PUBLIC_TERMINAL_PROMPT,
    "user@mini-control:~$"
  ),
  viewerMaxWidth: readText(process.env.NEXT_PUBLIC_VIEWER_MAX_WIDTH, "56rem"),
  viewerMaxHeight: readText(process.env.NEXT_PUBLIC_VIEWER_MAX_HEIGHT, "85vh"),
  storagePrefix: readStoragePrefix(process.env.NEXT_PUBLIC_STORAGE_PREFIX),
  terminalOpen: readBoolean(process.env.NEXT_PUBLIC_TERMINAL_OPEN, false),
  terminalHeight: readText(process.env.NEXT_PUBLIC_TERMINAL_HEIGHT, "38vh"),
  terminalHistoryLimit: readInteger(
    process.env.NEXT_PUBLIC_TERMINAL_HISTORY_LIMIT,
    100,
    1,
    5000
  ),
  terminalLogLines: readInteger(
    process.env.NEXT_PUBLIC_TERMINAL_LOG_LINES,
    200,
    1,
    10000
  ),
  terminalFinalLogLines: readInteger(
    process.env.NEXT_PUBLIC_TERMINAL_FINAL_LOG_LINES,
    500,
    1,
    10000
  ),
  terminalMaxReconnects: readInteger(
    process.env.NEXT_PUBLIC_TERMINAL_MAX_RECONNECTS,
    3,
    0,
    20
  ),
  terminalReconnectDelay: readInteger(
    process.env.NEXT_PUBLIC_TERMINAL_RECONNECT_DELAY,
    300,
    0,
    60000
  ),
  autocompleteDelay: readInteger(
    process.env.NEXT_PUBLIC_AUTOCOMPLETE_DELAY,
    150,
    0,
    5000
  ),
  maxSuggestions: readInteger(
    process.env.NEXT_PUBLIC_MAX_SUGGESTIONS,
    8,
    1,
    50
  ),
  historySuggestions: readInteger(
    process.env.NEXT_PUBLIC_HISTORY_SUGGESTIONS,
    4,
    1,
    50
  ),
  showHidden: readBoolean(process.env.NEXT_PUBLIC_SHOW_HIDDEN, false),
  typeFilter: readTypeFilter(process.env.NEXT_PUBLIC_TYPE_FILTER, "all"),
};
