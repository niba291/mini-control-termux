"use client";

import { forwardRef, TextareaHTMLAttributes } from "react";
import { cn } from "@/utils/cn";

export type TextareaVariant = "default" | "editor" | "terminal";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  variant?: TextareaVariant;
}

const BASE =
  "outline-none disabled:cursor-not-allowed disabled:opacity-50 transition-colors";

const VARIANTS: Record<TextareaVariant, string> = {
  default:
    "w-full rounded-lg border border-border-strong bg-field px-3 py-2.5 text-sm text-foreground placeholder-muted focus:ring-2 focus:ring-primary",
  editor:
    "w-full h-full resize-none bg-canvas p-4 font-mono text-sm text-foreground",
  terminal:
    "w-full resize-y rounded-md border border-terminal-border-strong bg-terminal-active px-2.5 py-2 font-mono text-xs text-terminal-text placeholder-terminal-muted focus:border-terminal-blue",
};

const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea({ variant = "default", className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn(BASE, VARIANTS[variant], className)}
        {...props}
      />
    );
  }
);

export default Textarea;
