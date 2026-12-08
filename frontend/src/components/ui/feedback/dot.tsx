"use client";

import { cn } from "@/utils/cn";

export type DotTone = "primary" | "success" | "muted" | "warning" | "danger";

interface DotProps {
  tone?: DotTone;
  pulse?: boolean;
  className?: string;
}

const TONES: Record<DotTone, string> = {
  primary: "bg-primary",
  success: "bg-terminal-green",
  muted: "bg-terminal-active-strong",
  warning: "bg-warning",
  danger: "bg-danger-solid",
};

export default function Dot({
  tone = "primary",
  pulse = false,
  className,
}: DotProps) {
  return (
    <span
      className={cn(
        "inline-block h-1.5 w-1.5 shrink-0 rounded-full",
        TONES[tone],
        pulse && "animate-pulse",
        className
      )}
    />
  );
}
