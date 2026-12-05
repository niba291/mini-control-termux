"use client";

import { useState } from "react";
import { FileEntry } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { cn } from "@/utils/cn";
import { Button } from "@/components/ui/buttons";

interface BreadcrumbItem {
  name: string;
  path: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  onSelect: (path: string) => void;
  onDropOnPath?: (source: FileEntry, path: string) => void;
}

export default function Breadcrumb({
  items,
  onSelect,
  onDropOnPath,
}: BreadcrumbProps) {
  const [dropPath, setDropPath] = useState<string | null>(null);

  const handleDragOver = (e: React.DragEvent, path: string) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    setDropPath(path);
  };

  const handleDragLeave = () => {
    setDropPath(null);
  };

  const handleDrop = (e: React.DragEvent, path: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropPath(null);

    const raw = e.dataTransfer.getData("application/x-file-entry");
    if (!raw) return;

    try {
      const source = JSON.parse(raw) as FileEntry;
      onDropOnPath?.(source, path);
    } catch { }
  };

  const dropClasses = (path: string) =>
    dropPath === path
      ? "ring-2 ring-primary bg-primary-soft"
      : "";

  return (
    <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar text-sm">
      <Button
        variant="ghost"
        size="none"
        pill
        onClick={() => onSelect("/")}
        onDragOver={(e) => handleDragOver(e, "/")}
        onDragLeave={handleDragLeave}
        onDrop={(e) => handleDrop(e, "/")}
        className={cn(
          "shrink-0 gap-1.5 px-2.5 py-1 text-sm text-muted hover:bg-surface-pressed hover:text-muted",
          dropClasses("/")
        )}
      >
        <span className="text-[11px]">🏠</span>
        <span className="font-medium">{TEXT.sidebar.drive}</span>
      </Button>

      {items.map((item, i) => {
        const isLast = i === items.length - 1;
        return (
          <div key={item.path} className="flex items-center gap-0.5 shrink-0">
            <span className="text-border-strong text-xs">/</span>
            {isLast ? (
              <span
                onDragOver={(e) => handleDragOver(e, item.path)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, item.path)}
                className={cn(
                  "px-2.5 py-1 text-foreground font-medium truncate max-w-60 rounded-full",
                  dropClasses(item.path)
                )}
              >
                {item.name}
              </span>
            ) : (
              <Button
                variant="ghost"
                size="none"
                pill
                onClick={() => onSelect(item.path)}
                onDragOver={(e) => handleDragOver(e, item.path)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, item.path)}
                className={cn(
                  "max-w-50 truncate px-2.5 py-1 text-sm font-normal text-muted hover:bg-surface-pressed hover:text-muted",
                  dropClasses(item.path)
                )}
              >
                {item.name}
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
