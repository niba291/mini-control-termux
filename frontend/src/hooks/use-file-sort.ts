"use client";

import { useMemo, useState } from "react";
import { FileEntry } from "@/utils/api";

export type FileSortField = "name" | "size" | "modified";
export type SortDirection = "asc" | "desc";

interface FileSortState {
  field: FileSortField;
  direction: SortDirection;
}

export function useFileSort(entries: FileEntry[]) {
  const [sort, setSort] = useState<FileSortState>({
    field: "name",
    direction: "asc",
  });

  const sortedEntries = useMemo(() => {
    const collator = new Intl.Collator(undefined, {
      numeric: true,
      sensitivity: "base",
    });
    const direction = sort.direction === "asc" ? 1 : -1;

    return [...entries].sort((left, right) => {
      if (left.is_dir !== right.is_dir) return left.is_dir ? -1 : 1;

      let comparison = 0;
      if (sort.field === "name") {
        comparison = collator.compare(left.name, right.name);
      } else if (sort.field === "size") {
        comparison = left.size - right.size;
      } else {
        if (left.modified === null && right.modified !== null) return 1;
        if (left.modified !== null && right.modified === null) return -1;
        comparison = (left.modified ?? 0) - (right.modified ?? 0);
      }

      return comparison === 0
        ? collator.compare(left.name, right.name)
        : comparison * direction;
    });
  }, [entries, sort]);

  const toggleSort = (field: FileSortField) => {
    setSort((current) => ({
      field,
      direction:
        current.field === field && current.direction === "asc" ? "desc" : "asc",
    }));
  };

  return { sortedEntries, sort, toggleSort };
}