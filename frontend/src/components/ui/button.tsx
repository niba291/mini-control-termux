"use client";

import { ButtonHTMLAttributes } from "react";
import { cn } from "@/utils/cn";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "secondaryActive"
  | "ghost"
  | "subtle"
  | "danger"
  | "dangerGhost"
  | "link"
  | "primaryLink"
  | "terminalGhost"
  | "terminalAccent"
  | "terminalPrimary"
  | "terminalDanger"
  | "terminalSecondary"
  | "terminalRaised";

export type ButtonSize = "none" | "xs" | "xs-wide" | "sm" | "md" | "lg" | "icon" | "icon-sm" | "fab";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  pill?: boolean;
}

const BASE =
  "inline-flex items-center justify-center gap-2 font-medium transition-colors disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-primary-solid text-primary-foreground hover:bg-primary-solid-hover disabled:bg-control-off",
  secondary:
    "border border-border-control bg-surface text-muted-strong hover:bg-surface-hover disabled:opacity-40",
  secondaryActive:
    "border border-primary-border bg-primary-soft text-primary-strong disabled:opacity-40",
  ghost:
    "text-muted hover:bg-surface-hover hover:text-foreground disabled:opacity-40",
  subtle:
    "bg-primary-soft text-primary-strong hover:bg-primary-soft/70 disabled:opacity-40",
  danger:
    "bg-danger-solid text-danger-foreground hover:bg-danger-solid-hover disabled:opacity-40",
  dangerGhost:
    "text-danger hover:bg-danger-soft hover:text-danger-hover-text disabled:opacity-40",
  link: "text-muted underline underline-offset-4 hover:text-foreground disabled:opacity-40",
  primaryLink:
    "text-primary-strong underline underline-offset-4 hover:text-primary disabled:opacity-40",
  terminalGhost:
    "text-terminal-muted hover:bg-terminal-active hover:text-terminal-text disabled:opacity-40",
  terminalAccent:
    "text-terminal-blue hover:bg-terminal-active hover:text-terminal-blue disabled:opacity-40",
  terminalPrimary:
    "bg-primary-solid text-primary-foreground hover:bg-primary-solid-hover disabled:opacity-40",
  terminalDanger:
    "text-terminal-red hover:bg-terminal-red/10 disabled:opacity-40",
  terminalSecondary:
    "border border-terminal-border-strong bg-terminal-panel text-terminal-text hover:bg-terminal-active disabled:opacity-40",
  terminalRaised:
    "border border-terminal-border-strong bg-terminal-active text-terminal-text hover:bg-terminal-active-strong disabled:opacity-40",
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

export default function Button({
  variant = "secondary",
  size = "sm",
  pill = false,
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        BASE,
        VARIANTS[variant],
        SIZES[size],
        pill ? "rounded-full" : "rounded-lg",
        className
      )}
      {...props}
    />
  );
}
