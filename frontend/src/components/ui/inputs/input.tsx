"use client";

import { forwardRef, InputHTMLAttributes } from "react";
import { cn } from "@/utils/cn";
import { Theme } from "@/components/ui/theme";
import {
  FIELD_BASE,
  FieldSize,
  fieldClassName,
} from "@/components/ui/inputs/field-styles";

export type InputVariant = "default" | "search" | "file";

interface InputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  variant?: InputVariant;
  theme?: Theme;
  size?: FieldSize;
}

const VARIANTS: Record<Exclude<InputVariant, "default">, string> = {
  search:
    "w-full rounded-full border border-transparent bg-surface-muted py-2.5 pl-10 pr-4 text-sm text-foreground placeholder-muted focus:border-primary/40 focus:bg-surface focus:ring-2 focus:ring-primary/40",
  file: "w-full cursor-pointer text-xs text-muted-strong file:mr-4 file:rounded-full file:border-0 file:bg-primary-soft file:px-4 file:py-1.5 file:text-sm file:font-medium file:text-primary-strong hover:file:bg-primary-soft/70",
};

const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { variant = "default", theme = "surface", size = "md", className, ...props },
  ref
) {
  return (
    <input
      ref={ref}
      className={cn(
        FIELD_BASE,
        variant === "default"
          ? cn("w-full", fieldClassName(theme, size))
          : VARIANTS[variant],
        className
      )}
      {...props}
    />
  );
});

export default Input;
