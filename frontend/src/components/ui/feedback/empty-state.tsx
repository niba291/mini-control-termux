"use client";

import { ReactNode } from "react";
import { cn } from "@/utils/cn";
import { Tone } from "@/components/ui/tone";

interface EmptyStateProps {
  children: ReactNode;
  tone?: Tone;
  size?: "sm" | "lg";
  className?: string;
}

export default function EmptyState({
  children,
  tone = "surface",
  size = "lg",
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "text-center",
        tone === "terminal" ? "text-[11px] text-terminal-muted" : "text-sm text-subtle",
        size === "lg" ? "px-4 py-16" : "px-2 py-6",
        className
      )}
    >
      {children}
    </div>
  );
}
