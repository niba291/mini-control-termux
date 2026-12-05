"use client";

import { TEXT } from "@/config/texts";
import {
  ListItem,
  SegmentedControl,
  type SegmentedControlOption,
} from "@/components/ui/buttons";

export type ViewMode = "list" | "grid";
export type ViewModeOptionsVariant = "toggle" | "list";

const VIEW_MODES: SegmentedControlOption<ViewMode>[] = [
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
  if (variant === "toggle") {
    return (
      <SegmentedControl
        value={value}
        onChange={onChange}
        options={VIEW_MODES}
        ariaLabel={TEXT.viewOptions.layout}
      />
    );
  }

  return (
    <div className="px-2 pb-1">
      {VIEW_MODES.map((mode) => {
        const active = value === mode.value;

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
