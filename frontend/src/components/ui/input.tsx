"use client";

import { forwardRef, InputHTMLAttributes } from "react";
import { cn } from "@/utils/cn";

export type InputVariant =
  | "default"
  | "search"
  | "file"
  | "terminal"
  | "terminalInline";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  variant?: InputVariant;
}

const BASE =
  "outline-none disabled:cursor-not-allowed disabled:opacity-50 transition-colors";

const VARIANTS: Record<InputVariant, string> = {
  default:
    "w-full rounded-lg border border-border-strong bg-field px-3 py-2.5 text-sm text-foreground placeholder-muted focus:ring-2 focus:ring-primary",
  search:
    "w-full rounded-full border border-transparent bg-surface-muted py-2.5 pl-10 pr-4 text-sm text-foreground placeholder-muted focus:border-primary/40 focus:bg-surface focus:ring-2 focus:ring-primary/40",
  file:
    "w-full cursor-pointer text-xs text-muted-strong file:mr-4 file:rounded-full file:border-0 file:bg-primary-soft file:px-4 file:py-1.5 file:text-sm file:font-medium file:text-primary-strong hover:file:bg-primary-soft/70",
  terminal:
    "w-full rounded-md border border-terminal-border-strong bg-terminal-active px-2.5 py-2 text-xs text-terminal-text placeholder-terminal-muted focus:border-terminal-blue",
  terminalInline:
    "min-w-0 flex-1 rounded-md border border-terminal-border-strong bg-terminal-active px-2 py-1 text-[11px] text-terminal-text placeholder-terminal-muted focus:border-terminal-blue",
};

const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { variant = "default", className, ...props },
  ref
) {
  return (
    <input
      ref={ref}
      className={cn(BASE, VARIANTS[variant], className)}
      {...props}
    />
  );
});

export default Input;
