"use client";

import { useEffect, useState } from "react";
import { ENV } from "@/config/env";
import { FileTypeFilter } from "@/utils/media";

const VIEW_OPTIONS_KEY = `${ENV.storagePrefix}:view-options`;

interface StoredViewOptions {
  showHidden: boolean;
  typeFilter: FileTypeFilter;
  viewMode: "list" | "grid";
}

function readStoredViewOptions(): Partial<StoredViewOptions> | null {
  try {
    const raw = window.localStorage.getItem(VIEW_OPTIONS_KEY);
    return raw ? (JSON.parse(raw) as Partial<StoredViewOptions>) : null;
  } catch {
    return null;
  }
}

function writeStoredViewOptions(options: StoredViewOptions) {
  try {
    window.localStorage.setItem(VIEW_OPTIONS_KEY, JSON.stringify(options));
  } catch {
    return;
  }
}

export function useFileViewOptions() {
  const [showHidden, setShowHidden] = useState(ENV.showHidden);
  const [typeFilter, setTypeFilter] = useState<FileTypeFilter>(ENV.typeFilter);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const stored = readStoredViewOptions();
      if (stored) {
        if (typeof stored.showHidden === "boolean") {
          setShowHidden(stored.showHidden);
        }
        if (stored.typeFilter) {
          setTypeFilter(stored.typeFilter);
        }
        if (stored.viewMode === "list" || stored.viewMode === "grid") {
          setViewMode(stored.viewMode);
        }
      }

      setLoaded(true);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    writeStoredViewOptions({ showHidden, typeFilter, viewMode });
  }, [showHidden, typeFilter, viewMode, loaded]);

  return {
    showHidden,
    setShowHidden,
    typeFilter,
    setTypeFilter,
    viewMode,
    setViewMode,
  };
}
