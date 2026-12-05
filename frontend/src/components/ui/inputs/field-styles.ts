import { Theme } from "@/components/ui/theme";

export type FieldSize = "sm" | "md";

export const FIELD_BASE =
  "outline-none disabled:cursor-not-allowed disabled:opacity-50 transition-colors";

const FIELD_THEMES: Record<Theme, string> = {
  surface:
    "rounded-lg border border-border-strong bg-field text-foreground placeholder-muted focus:ring-2 focus:ring-primary",
  terminal:
    "rounded-md border border-terminal-border-strong bg-terminal-active text-terminal-text placeholder-terminal-muted focus:border-terminal-blue",
};

const FIELD_SIZES: Record<Theme, Record<FieldSize, string>> = {
  surface: {
    sm: "px-2.5 py-2 text-xs",
    md: "px-3 py-2.5 text-sm",
  },
  terminal: {
    sm: "px-2 py-1 text-[11px]",
    md: "px-2.5 py-2 text-xs",
  },
};

export function fieldClassName(theme: Theme, size: FieldSize) {
  return `${FIELD_THEMES[theme]} ${FIELD_SIZES[theme][size]}`;
}
