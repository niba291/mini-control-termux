"use client";

import { ReactNode } from "react";
import { cn } from "@/utils/cn";
import { Theme } from "@/components/ui/theme";

interface FormFieldProps {
  label: string;
  children: ReactNode;
  tone?: Theme;
  className?: string;
}

export default function FormField({
  label,
  children,
  tone = "surface",
  className,
}: FormFieldProps) {
  return (
    <label
      className={cn(
        "block",
        tone === "terminal" ? "text-[11px] text-terminal-muted" : "text-sm text-muted-strong",
        className
      )}
    >
      {label}
      {children}
    </label>
  );
}
