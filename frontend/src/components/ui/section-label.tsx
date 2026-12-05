"use client";

import { ElementType, ReactNode } from "react";
import { cn } from "@/utils/cn";
import { Theme } from "@/components/ui/theme";

type SectionLabelTone = Theme | "subtle";

interface SectionLabelProps {
  children: ReactNode;
  tone?: SectionLabelTone;
  as?: ElementType;
  className?: string;
}

const TONES: Record<SectionLabelTone, string> = {
  surface: "text-muted",
  subtle: "text-subtle",
  terminal: "text-terminal-muted",
};

export default function SectionLabel({
  children,
  tone = "surface",
  as: Component = "p",
  className,
}: SectionLabelProps) {
  return (
    <Component
      className={cn(
        "font-semibold uppercase tracking-wide",
        tone === "terminal" ? "text-[10px]" : "text-[11px]",
        TONES[tone],
        className
      )}
    >
      {children}
    </Component>
  );
}
