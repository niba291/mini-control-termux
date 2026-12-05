"use client";

import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";
import { ListItem } from "@/components/ui/buttons";

export type ViewMode = "list" | "grid";

const VIEW_MODES: { value: ViewMode; label: string; icon: string }[] = [
  { value: "list", label: TEXT.viewOptions.listView, icon: "☷" },
  { value: "grid", label: TEXT.viewOptions.gridView, icon: "▦" },
];

interface ViewModeOptionsProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}

export function ViewModeToggle({ value, onChange }: ViewModeOptionsProps) {
  return (
    <div
      className="flex items-center rounded-md border border-border-control p-0.5"
      role="group"
      aria-label={TEXT.viewOptions.layout}
    >
      {VIEW_MODES.map((mode) => (
        <Button
          key={mode.value}
          bare
          className={`flex h-8 w-8 items-center justify-center rounded text-base ${
            value === mode.value
              ? "bg-surface-active text-foreground"
              : "text-muted hover:bg-surface-hover"
          }`}
          onClick={() => onChange(mode.value)}
          aria-label={mode.label}
          title={mode.label}
          aria-pressed={value === mode.value}
        >
          {mode.icon}
        </Button>
      ))}
    </div>
  );
}

export function ViewModeList({ value, onChange }: ViewModeOptionsProps) {
  return (
    <div className="px-2 pb-1">
      {VIEW_MODES.map((mode) => (
        <ListItem
          key={mode.value}
          size="sm"
          active={value === mode.value}
          leading={<span className="text-base leading-none">{mode.icon}</span>}
          trailing={
            value === mode.value ? <span className="text-xs">✓</span> : undefined
          }
          onClick={() => onChange(mode.value)}
        >
          {mode.label}
        </ListItem>
      ))}
    </div>
  );
}
