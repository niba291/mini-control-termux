"use client";

import { forwardRef, InputHTMLAttributes } from "react";
import { cn } from "@/utils/cn";
import { FIELD_BASE, FIELD_SURFACE, FIELD_TERMINAL } from "@/components/ui/inputs/field-styles";

export type InputVariant =
  | "default"
  | "search"
  | "file"
  | "terminal"
  | "terminalInline";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  variant?: InputVariant;
}

const VARIANTS: Record<InputVariant, string> = {
  default: `w-full px-3 py-2.5 ${FIELD_SURFACE}`,
  search:
    "w-full rounded-full border border-transparent bg-surface-muted py-2.5 pl-10 pr-4 text-sm text-foreground placeholder-muted focus:border-primary/40 focus:bg-surface focus:ring-2 focus:ring-primary/40",
  file:
    "w-full cursor-pointer text-xs text-muted-strong file:mr-4 file:rounded-full file:border-0 file:bg-primary-soft file:px-4 file:py-1.5 file:text-sm file:font-medium file:text-primary-strong hover:file:bg-primary-soft/70",
  terminal: `w-full px-2.5 py-2 ${FIELD_TERMINAL}`,
  terminalInline: `min-w-0 flex-1 px-2 py-1 text-[11px] ${FIELD_TERMINAL}`,
};

const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { variant = "default", className, ...props },
  ref
) {
  return (
    <input
      ref={ref}
      className={cn(FIELD_BASE, VARIANTS[variant], className)}
      {...props}
    />
  );
});

export default Input;
