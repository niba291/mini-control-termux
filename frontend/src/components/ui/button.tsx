"use client";

import { ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/utils/cn";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "dangerGhost"
  | "link"
  | "primaryLink";

export type ButtonTheme = "surface" | "terminal";

export type ButtonSize =
  | "none"
  | "xs"
  | "xs-wide"
  | "sm"
  | "md"
  | "lg"
  | "icon"
  | "icon-sm"
  | "fab";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  theme?: ButtonTheme;
  size?: ButtonSize;
  pill?: boolean;
  active?: boolean;
  bare?: boolean;
}

const INTERACTION =
  "transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40";
const BASE = `inline-flex items-center justify-center gap-2 font-medium ${INTERACTION}`;

const VARIANTS: Record<ButtonTheme, Record<ButtonVariant, string>> = {
  surface: {
    primary:
      "bg-primary-solid text-primary-foreground hover:bg-primary-solid-hover disabled:bg-control-off",
    secondary:
      "border border-border-control bg-surface text-muted-strong hover:bg-surface-hover disabled:opacity-40",
    ghost:
      "text-muted hover:bg-surface-hover hover:text-foreground disabled:opacity-40",
    danger:
      "bg-danger-solid text-danger-foreground hover:bg-danger-solid-hover disabled:opacity-40",
    dangerGhost:
      "text-danger hover:bg-danger-soft hover:text-danger-hover-text disabled:opacity-40",
    link: "text-muted underline underline-offset-4 hover:text-foreground disabled:opacity-40",
    primaryLink:
      "text-primary-strong underline underline-offset-4 hover:text-primary disabled:opacity-40",
  },
  terminal: {
    primary:
      "bg-primary-solid text-primary-foreground hover:bg-primary-solid-hover disabled:opacity-40",
    secondary:
      "border border-terminal-border-strong bg-terminal-active text-terminal-text hover:bg-terminal-active-strong disabled:opacity-40",
    ghost:
      "text-terminal-muted hover:bg-terminal-active hover:text-terminal-text disabled:opacity-40",
    danger:
      "bg-terminal-red/10 text-terminal-red hover:bg-terminal-red/20 disabled:opacity-40",
    dangerGhost:
      "text-terminal-red hover:bg-terminal-red/10 disabled:opacity-40",
    link: "text-terminal-blue underline underline-offset-4 hover:text-terminal-text disabled:opacity-40",
    primaryLink:
      "text-terminal-blue underline underline-offset-4 hover:text-terminal-text disabled:opacity-40",
  },
};

const ACTIVE: Record<ButtonTheme, string> = {
  surface: "border border-primary-border bg-primary-soft text-primary-strong",
  terminal: "bg-terminal-active text-terminal-blue",
};

const SIZES: Record<ButtonSize, string> = {
  none: "",
  xs: "px-2 py-1 text-[11px]",
  "xs-wide": "px-3 py-1.5 text-[11px]",
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2 text-sm",
  lg: "px-4 py-2.5 text-sm",
  icon: "h-9 w-9 text-base",
  "icon-sm": "h-7 w-7 text-sm",
  fab: "h-12 w-12 text-lg",
};

export default forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "secondary",
    theme = "surface",
    size = "sm",
    pill = false,
    active = false,
    bare = false,
    className,
    type = "button",
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        bare
          ? INTERACTION
          : cn(
              BASE,
              active ? ACTIVE[theme] : VARIANTS[theme][variant],
              SIZES[size],
              pill ? "rounded-full" : "rounded-lg"
            ),
        className
      )}
      {...props}
    />
  );
});
