"use client";

import { forwardRef, HTMLAttributes } from "react";
import { cn } from "@/utils/cn";

export type MenuPanelTone = "surface" | "terminal";
export type MenuPanelElevation = "md" | "lg" | "xl";

interface MenuPanelProps extends HTMLAttributes<HTMLDivElement> {
  tone?: MenuPanelTone;
  elevation?: MenuPanelElevation;
}

const TONES: Record<MenuPanelTone, string> = {
  surface: "rounded-xl border border-border bg-surface",
  terminal:
    "rounded-lg border border-terminal-border-strong bg-terminal-panel",
};

const ELEVATIONS: Record<MenuPanelElevation, string> = {
  md: "shadow-lg",
  lg: "shadow-xl",
  xl: "shadow-2xl",
};

const MenuPanel = forwardRef<HTMLDivElement, MenuPanelProps>(function MenuPanel(
  { tone = "surface", elevation = "xl", className, ...props },
  ref
) {
  return (
    <div
      ref={ref}
      className={cn(TONES[tone], ELEVATIONS[elevation], className)}
      {...props}
    />
  );
});

export default MenuPanel;
