"use client";

import { useEffect, useRef, useState } from "react";
import { FileTypeFilter } from "@/utils/media";

const FILTERS: { value: FileTypeFilter; label: string; icon: string }[] = [
  { value: "all", label: "Todos", icon: "🗂️" },
  { value: "folder", label: "Carpetas", icon: "📁" },
  { value: "image", label: "Imágenes", icon: "🖼️" },
  { value: "video", label: "Videos", icon: "🎬" },
  { value: "audio", label: "Audio", icon: "🎵" },
  { value: "document", label: "Documentos", icon: "📕" },
  { value: "code", label: "Código", icon: "📜" },
  { value: "other", label: "Otros", icon: "📄" },
];

interface ViewOptionsProps {
  showHidden: boolean;
  onShowHiddenChange: (value: boolean) => void;
  typeFilter: FileTypeFilter;
  onTypeFilterChange: (value: FileTypeFilter) => void;
}

export default function ViewOptions({
  showHidden,
  onShowHiddenChange,
  typeFilter,
  onTypeFilterChange,
}: ViewOptionsProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const active = showHidden || typeFilter !== "all";

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="true"
        className={`relative flex items-center gap-2 px-4 py-2.5 rounded-full border text-sm font-medium transition shadow-sm hover:shadow ${
          active
            ? "bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
            : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200"
        }`}
      >
        <span className="text-base leading-none">⚙️</span>
        Vista
        {active && (
          <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-64 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-xl py-2 z-30">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0">
              <p className="text-sm text-zinc-800 dark:text-zinc-200">
                Mostrar ocultos
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Archivos y carpetas que empiezan por «.»
              </p>
            </div>
            <button
              role="switch"
              aria-checked={showHidden}
              onClick={() => onShowHiddenChange(!showHidden)}
              className={`relative shrink-0 w-10 h-6 rounded-full transition-colors ${
                showHidden
                  ? "bg-blue-600"
                  : "bg-zinc-300 dark:bg-zinc-600"
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  showHidden ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />

          <p className="px-4 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Tipo de archivo
          </p>

          <div className="px-2 pb-1">
            {FILTERS.map((filter) => {
              const selected = typeFilter === filter.value;
              return (
                <button
                  key={filter.value}
                  onClick={() => onTypeFilterChange(filter.value)}
                  className={`w-full flex items-center gap-2.5 text-left px-2.5 py-2 rounded-lg text-sm transition-colors ${
                    selected
                      ? "bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300"
                      : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  <span className="text-base leading-none">{filter.icon}</span>
                  <span className="flex-1">{filter.label}</span>
                  {selected && <span className="text-xs">✓</span>}
                </button>
              );
            })}
          </div>

          {active && (
            <>
              <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
              <div className="px-2">
                <button
                  onClick={() => {
                    onShowHiddenChange(false);
                    onTypeFilterChange("all");
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg text-sm text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  ↺ Restablecer vista
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
