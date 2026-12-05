"use client";

import { Button } from "@/components/ui/buttons";
import {
  FileSortField,
  SortDirection,
} from "@/hooks/use-file-sort";

interface FileSortHeaderProps {
  field: FileSortField;
  label: string;
  activeField: FileSortField;
  direction: SortDirection;
  onSort: (field: FileSortField) => void;
}

export default function FileSortHeader({
  field,
  label,
  activeField,
  direction,
  onSort,
}: FileSortHeaderProps) {
  const isActive = field === activeField;

  return (
    <div
      role="columnheader"
      aria-sort={
        isActive ? (direction === "asc" ? "ascending" : "descending") : "none"
      }
    >
      <Button
        variant="ghost"
        size="none"
        className="gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted hover:bg-transparent hover:text-foreground"
        onClick={() => onSort(field)}
        aria-label={`Ordenar por ${label}`}
      >
        {label}
        {isActive && (
          <span aria-hidden="true">{direction === "asc" ? "↑" : "↓"}</span>
        )}
      </Button>
    </div>
  );
}
