"use client";

import { useEffect, useRef, useState } from "react";
import { FileTypeFilter } from "@/utils/media";
import { TEXT } from "@/config/texts";
import { cn } from "@/utils/cn";
import { Button, ListItem } from "@/components/ui/buttons";
import Switch from "@/components/ui/switch";
import SectionLabel from "@/components/ui/section-label";
import { MenuPanel } from "@/components/ui/overlays";
import { Dot } from "@/components/ui/feedback";
import { useSettings } from "@/hooks/use-settings";

const FILTERS: { value: FileTypeFilter; label: string; icon: string }[] = [
  { value: "all", label: TEXT.viewOptions.filters.all, icon: "🗂️" },
  { value: "folder", label: TEXT.viewOptions.filters.folder, icon: "📁" },
  { value: "image", label: TEXT.viewOptions.filters.image, icon: "🖼️" },
  { value: "video", label: TEXT.viewOptions.filters.video, icon: "🎬" },
  { value: "audio", label: TEXT.viewOptions.filters.audio, icon: "🎵" },
  { value: "document", label: TEXT.viewOptions.filters.document, icon: "📕" },
  { value: "code", label: TEXT.viewOptions.filters.code, icon: "📜" },
  { value: "other", label: TEXT.viewOptions.filters.other, icon: "📄" },
];

interface ViewOptionsProps {
  showHidden: boolean;
  onShowHiddenChange: (value: boolean) => void;
  typeFilter: FileTypeFilter;
  onTypeFilterChange: (value: FileTypeFilter) => void;
}

interface ViewOptionsContentProps extends ViewOptionsProps {
  className?: string;
}

export function ViewOptionsContent({
  showHidden,
  onShowHiddenChange,
  typeFilter,
  onTypeFilterChange,
  className,
}: ViewOptionsContentProps) {
  const active = showHidden || typeFilter !== "all";

  return (
    <div className={cn(className)}>
      <div className="flex items-center justify-between gap-3 px-4 py-2.5">
        <div className="min-w-0">
          <p className="text-sm text-foreground">{TEXT.viewOptions.showHidden}</p>
          <p className="text-[11px] text-muted">
            {TEXT.viewOptions.hiddenHint}
          </p>
        </div>

        <Switch checked={showHidden} onCheckedChange={onShowHiddenChange} />
      </div>

      <div className="my-1 border-t border-border-subtle" />

      <SectionLabel className="px-4 pt-1.5 pb-1">
        {TEXT.viewOptions.fileType}
      </SectionLabel>

      <div className="px-2 pb-1">
        {FILTERS.map((filter) => {
          const selected = typeFilter === filter.value;
          return (
            <ListItem
              key={filter.value}
              size="sm"
              active={selected}
              leading={
                <span className="text-base leading-none">{filter.icon}</span>
              }
              trailing={selected ? <span className="text-xs">✓</span> : undefined}
              onClick={() => onTypeFilterChange(filter.value)}
            >
              {filter.label}
            </ListItem>
          );
        })}
      </div>

      {active && (
        <>
          <div className="my-1 border-t border-border-subtle" />
          <div className="px-2">
            <ListItem
              size="sm"
              onClick={() => {
                onShowHiddenChange(false);
                onTypeFilterChange("all");
              }}
            >
              {TEXT.viewOptions.reset}
            </ListItem>
          </div>
        </>
      )}
    </div>
  );
}

export default function ViewOptions({
  showHidden,
  onShowHiddenChange,
  typeFilter,
  onTypeFilterChange,
}: ViewOptionsProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { shortcuts } = useSettings();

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
      if (event.key === (shortcuts["close"] ?? "Escape")) setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, shortcuts]);

  const active = showHidden || typeFilter !== "all";

  return (
    <div ref={containerRef} className="relative">
      <Button
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={TEXT.viewOptions.title}
        variant="secondary"
        active={active}
        size="none"
        pill
        className="relative h-10 w-10 px-0 text-sm shadow-sm hover:shadow md:h-auto md:w-auto md:px-4 md:py-2.5"
      >
        <span className="text-base leading-none">⚙️</span>
        <span className="hidden md:inline">{TEXT.viewOptions.title}</span>
        {active && <Dot />}
      </Button>

      {open && (
        <MenuPanel
          elevation="lg"
          className="absolute right-0 mt-2 w-64 py-2 z-30"
        >
          <ViewOptionsContent
            showHidden={showHidden}
            onShowHiddenChange={onShowHiddenChange}
            typeFilter={typeFilter}
            onTypeFilterChange={onTypeFilterChange}
          />
        </MenuPanel>
      )}
    </div>
  );
}
