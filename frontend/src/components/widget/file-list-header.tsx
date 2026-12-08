"use client";

import { FileEntry } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { Breadcrumb } from "@/components/ui/files";

interface FileListHeaderProps {
  breadcrumbs: { name: string; path: string }[];
  total: number;
  loading: boolean;
  onNavigate: (path: string) => void;
  onDropOnPath: (entries: FileEntry[], path: string) => void;
}

export default function FileListHeader({
  breadcrumbs,
  total,
  loading,
  onNavigate,
  onDropOnPath,
}: FileListHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2.5 md:px-6">
      <Breadcrumb
        items={breadcrumbs}
        onSelect={onNavigate}
        onDropOnPath={onDropOnPath}
      />
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-[11px] text-muted whitespace-nowrap">
          {loading && total === 0 ? (
            <span
              className="inline-block h-3 w-16 animate-pulse rounded bg-surface-active align-middle"
              aria-hidden="true"
            />
          ) : (
            TEXT.files.itemCount(total)
          )}
        </span>
        {loading && (
          <span className="text-[10px] text-muted animate-pulse">
            cargando…
          </span>
        )}
      </div>
    </div>
  );
}
