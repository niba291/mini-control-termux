"use client";

import { FileEntry } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";

interface FileClipboardBannerProps {
  entries: FileEntry[];
  onCancel: () => void;
}

export default function FileClipboardBanner({
  entries,
  onCancel,
}: FileClipboardBannerProps) {
  return (
    <div className="flex items-center justify-between gap-3 px-6 py-2 bg-primary-soft border-b border-primary-border text-xs text-primary-strong">
      <span className="truncate">
        {entries.length === 1 ? (
          <>
            ✂️ <strong>{entries[0].name}</strong> {TEXT.files.cutPaste}
          </>
        ) : (
          <>✂️ {TEXT.files.cutPasteMany(entries.length)}</>
        )}
      </span>
      <Button
        variant="primaryLink"
        size="none"
        onClick={onCancel}
        className="shrink-0"
      >
        {TEXT.common.cancel}
      </Button>
    </div>
  );
}
