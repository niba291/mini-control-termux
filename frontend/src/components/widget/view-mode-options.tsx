"use client";

import { TEXT } from "@/config/texts";
import { Button, ListItem } from "@/components/ui/buttons";

export type ViewMode = "list" | "grid";
export type ViewModeOptionsVariant = "toggle" | "list";

const VIEW_MODES: { value: ViewMode; label: string; icon: string }[] = [
  { value: "list", label: TEXT.viewOptions.listView, icon: "☷" },
  { value: "grid", label: TEXT.viewOptions.gridView, icon: "▦" },
];

interface ViewModeOptionsProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  variant?: ViewModeOptionsVariant;
}

export default function ViewModeOptions({
  value,
  onChange,
  variant = "toggle",
}: ViewModeOptionsProps) {
  const isToggle = variant === "toggle";

  return (
    <div
      className={
        isToggle
          ? "flex items-center rounded-md border border-border-control p-0.5"
          : "px-2 pb-1"
      }
      role={isToggle ? "group" : undefined}
      aria-label={isToggle ? TEXT.viewOptions.layout : undefined}
    >
      {VIEW_MODES.map((mode) => {
        const active = value === mode.value;

        if (isToggle) {
          return (
            <Button
              key={mode.value}
              bare
              className={`flex h-8 w-8 items-center justify-center rounded text-base ${
                active
                  ? "bg-surface-active text-foreground"
                  : "text-muted hover:bg-surface-hover"
              }`}
              onClick={() => onChange(mode.value)}
              aria-label={mode.label}
              title={mode.label}
              aria-pressed={active}
            >
              {mode.icon}
            </Button>
          );
        }

        return (
          <ListItem
            key={mode.value}
            size="sm"
            active={active}
            leading={<span className="text-base leading-none">{mode.icon}</span>}
            trailing={active ? <span className="text-xs">✓</span> : undefined}
            onClick={() => onChange(mode.value)}
          >
            {mode.label}
          </ListItem>
        );
      })}
    </div>
  );
}
