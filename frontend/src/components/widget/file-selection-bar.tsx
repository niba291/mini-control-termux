"use client";

import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";

interface FileSelectionBarProps {
  count: number;
  onCut: () => void;
  onDelete: () => void;
  onClear: () => void;
}

export default function FileSelectionBar({
  count,
  onCut,
  onDelete,
  onClear,
}: FileSelectionBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-primary-border bg-primary-soft px-3 py-2 text-xs text-primary-strong md:px-6">
      <span className="font-medium" aria-live="polite">
        {TEXT.files.selectionCount(count)}
      </span>
      <span className="hidden text-muted-strong sm:inline">
        {TEXT.files.selectionHint}
      </span>
      <div className="ml-auto flex items-center gap-1">
        <Button variant="ghost" size="xs" onClick={onCut}>
          ✂️ {TEXT.action.cut}
        </Button>
        <Button variant="dangerGhost" size="xs" onClick={onDelete}>
          🗑️ {TEXT.button.delete}
        </Button>
        <Button variant="ghost" size="xs" onClick={onClear}>
          {TEXT.common.cancel}
        </Button>
      </div>
    </div>
  );
}
