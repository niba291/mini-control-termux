"use client";

import { forwardRef, TextareaHTMLAttributes } from "react";
import { cn } from "@/utils/cn";
import { Theme } from "@/components/ui/theme";
import {
  FIELD_BASE,
  FieldSize,
  fieldClassName,
} from "@/components/ui/inputs/field-styles";

export type TextareaVariant = "default" | "editor";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  variant?: TextareaVariant;
  theme?: Theme;
  size?: FieldSize;
}

const EDITOR =
  "h-full w-full resize-none bg-canvas p-4 font-mono text-sm text-foreground";

const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    { variant = "default", theme = "surface", size = "md", className, ...props },
    ref
  ) {
    return (
      <textarea
        ref={ref}
        className={cn(
          FIELD_BASE,
          variant === "editor"
            ? EDITOR
            : cn(
                "w-full",
                fieldClassName(theme, size),
                theme === "terminal" && "resize-y font-mono"
              ),
          className
        )}
        {...props}
      />
    );
  }
);

export default Textarea;
