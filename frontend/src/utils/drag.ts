import { FileEntry } from "@/utils/api";

export const FILE_ENTRIES_MIME = "application/x-file-entries";

export function setDragEntries(
  dataTransfer: DataTransfer,
  entries: FileEntry[]
): void {
  if (entries.length === 0) return;
  dataTransfer.setData(FILE_ENTRIES_MIME, JSON.stringify(entries));
  dataTransfer.effectAllowed = "move";
}

export function getDragEntries(dataTransfer: DataTransfer): FileEntry[] {
  const raw = dataTransfer.getData(FILE_ENTRIES_MIME);
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FileEntry[]) : [];
  } catch {
    return [];
  }
}
