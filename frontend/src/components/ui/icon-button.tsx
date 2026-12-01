"use client";

import { ButtonHTMLAttributes } from "react";
import { cn } from "@/utils/cn";

export type IconButtonTone = "muted" | "success" | "danger";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: IconButtonTone;
  size?: "xs" | "sm";
  label?: string;
}

const BASE =
  "inline-flex items-center justify-center rounded transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40";

const SIZES = {
  xs: "px-1.5 py-1 text-[10px]",
  sm: "px-1.5 py-1 text-[11px]",
};

const TONES: Record<IconButtonTone, string> = {
  muted:
    "text-terminal-muted hover:bg-terminal-active hover:text-terminal-text",
  success:
    "text-terminal-green hover:bg-terminal-active hover:text-terminal-green",
  danger:
    "text-terminal-red hover:bg-terminal-red/10 hover:text-terminal-red",
};

export default function IconButton({
  tone = "muted",
  size = "sm",
  label,
  className,
  type = "button",
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      title={label}
      aria-label={label}
      className={cn(BASE, SIZES[size], TONES[tone], className)}
      {...props}
    >
      {children}
    </button>
  );
}
