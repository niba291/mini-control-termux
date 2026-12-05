"use client";

import { ButtonHTMLAttributes } from "react";
import Button from "@/components/ui/buttons/button";
import { cn } from "@/utils/cn";

export type IconButtonTone = "muted" | "success" | "danger";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: IconButtonTone;
  size?: "xs" | "sm";
  label?: string;
}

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
  ...props
}: IconButtonProps) {
  return (
    <Button
      bare
      title={label}
      aria-label={label}
      className={cn(
        "inline-flex items-center justify-center rounded",
        SIZES[size],
        TONES[tone],
        className
      )}
      {...props}
    />
  );
}
