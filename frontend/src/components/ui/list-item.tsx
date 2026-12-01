"use client";

import { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/utils/cn";

export type ListItemTone = "surface" | "terminal";
export type ListItemSize = "none" | "xs" | "sm" | "md" | "lg";

interface ListItemProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: ListItemTone;
  size?: ListItemSize;
  active?: boolean;
  activeVariant?: "primary" | "neutral";
  danger?: boolean;
  pill?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  fullWidth?: boolean;
}

const BASE =
  "flex items-center text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40";

const SIZES: Record<ListItemSize, string> = {
  none: "",
  xs: "gap-2 rounded-lg px-2 py-1.5 text-xs",
  sm: "gap-2.5 rounded-lg px-2.5 py-2 text-sm",
  md: "gap-2.5 px-4 py-2 text-sm",
  lg: "gap-3 px-4 py-2.5 text-sm",
};

export default function ListItem({
  tone = "surface",
  size = "md",
  active = false,
  activeVariant = "primary",
  danger = false,
  pill = false,
  leading,
  trailing,
  fullWidth = true,
  className,
  type = "button",
  children,
  ...props
}: ListItemProps) {
  const stateClasses = danger
    ? tone === "terminal"
      ? "text-terminal-red hover:bg-terminal-red/10"
      : "text-danger hover:bg-danger-soft hover:text-danger-hover-text"
    : active
      ? tone === "terminal"
        ? "bg-terminal-active text-terminal-text"
        : activeVariant === "neutral"
          ? "bg-surface-muted text-foreground"
          : "bg-primary-soft text-primary-strong"
      : tone === "terminal"
        ? "text-terminal-muted hover:bg-terminal-active hover:text-terminal-text"
        : "text-muted-strong hover:bg-surface-hover";

  return (
    <button
      type={type}
      className={cn(
        BASE,
        SIZES[size],
        stateClasses,
        fullWidth && "w-full",
        pill && "rounded-full",
        className
      )}
      {...props}
    >
      {leading}
      <span className="min-w-0 flex-1">{children}</span>
      {trailing && <span className="ml-auto shrink-0">{trailing}</span>}
    </button>
  );
}
