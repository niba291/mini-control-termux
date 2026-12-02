"use client";

import { useState } from "react";
import { FileSort, FileSortField, SortDirection } from "@/utils/api";

export type { FileSortField, SortDirection };

const DEFAULT_DIRECTION: Record<FileSortField, SortDirection> = {
  name: "asc",
  size: "desc",
  date: "desc",
};

export function useFileSort() {
  const [sort, setSort] = useState<FileSort>({
    field: "name",
    direction: "asc",
  });

  const toggleSort = (field: FileSortField) => {
    setSort((current) =>
      current.field === field
        ? {
            field,
            direction: current.direction === "asc" ? "desc" : "asc",
          }
        : { field, direction: DEFAULT_DIRECTION[field] }
    );
  };

  return { sort, toggleSort };
}
