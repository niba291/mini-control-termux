"use client";

import { useMemo, useState } from "react";
import { FileEntry } from "@/utils/api";
import { FileTypeFilter, matchesTypeFilter } from "@/utils/media";

interface UseFileSearchOptions {
  entries: FileEntry[];
  path: string;
  showHidden: boolean;
  typeFilter: FileTypeFilter;
}

export function useFileSearch({
  entries,
  path,
  showHidden,
  typeFilter,
}: UseFileSearchOptions) {
  const [searchState, setSearchState] = useState({ path, value: "" });
  const search = searchState.path === path ? searchState.value : "";
  const setSearch = (value: string) => setSearchState({ path, value });

  const filteredEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (!showHidden && entry.name.startsWith(".")) return false;
      if (!matchesTypeFilter(entry.name, entry.is_dir, typeFilter)) return false;
      if (query && !entry.name.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [entries, search, showHidden, typeFilter]);

  return { search, setSearch, filteredEntries };
}
