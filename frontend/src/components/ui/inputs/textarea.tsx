"use client";

import { forwardRef, TextareaHTMLAttributes } from "react";
import { cn } from "@/utils/cn";
import { FIELD_BASE, FIELD_SURFACE, FIELD_TERMINAL } from "@/components/ui/inputs/field-styles";

export type TextareaVariant = "default" | "editor" | "terminal";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  variant?: TextareaVariant;
}

const VARIANTS: Record<TextareaVariant, string> = {
  default: `w-full px-3 py-2.5 ${FIELD_SURFACE}`,
  editor:
    "w-full h-full resize-none bg-canvas p-4 font-mono text-sm text-foreground",
  terminal: `w-full resize-y px-2.5 py-2 font-mono ${FIELD_TERMINAL}`,
};

const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea({ variant = "default", className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn(FIELD_BASE, VARIANTS[variant], className)}
        {...props}
      />
    );
  }
);

export default Textarea;
