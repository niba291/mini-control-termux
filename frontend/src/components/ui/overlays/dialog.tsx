"use client";

import { FormEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import { TEXT } from "@/config/texts";
import { cn } from "@/utils/cn";
import { Button } from "@/components/ui/buttons";
import { Tone } from "@/components/ui/tone";

interface DialogProps {
  open: boolean;
  title: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  onClose?: () => void;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  error?: string | null;
  size?: "md" | "lg" | "xl";
  tone?: Tone;
  titleId?: string;
  titleClassName?: string;
  panelClassName?: string;
  overlayClassName?: string;
  actionsClassName?: string;
  closeOnEscape?: boolean;
  closeKey?: string;
}

const SIZES: Record<NonNullable<DialogProps["size"]>, string> = {
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-3xl",
};

export default function Dialog({
  open,
  title,
  children,
  actions,
  onClose,
  onSubmit,
  error,
  size = "md",
  tone = "surface",
  titleId,
  titleClassName,
  panelClassName,
  overlayClassName,
  actionsClassName,
  closeOnEscape = false,
  closeKey = "Escape",
}: DialogProps) {
  if (!open || typeof document === "undefined") return null;

  const isTerminal = tone === "terminal";

  const content = (
    <>
      <div className={cn("flex items-center justify-between gap-3", titleClassName ?? "mb-4")}>
        <h2
          id={titleId}
          className={cn(
            "font-medium",
            isTerminal ? "text-sm text-terminal-text" : "text-base text-foreground"
          )}
        >
          {title}
        </h2>
        {isTerminal && onClose && (
          <Button theme="terminal" variant="ghost" size="xs" onClick={onClose}>
            {TEXT.terminal.close}
          </Button>
        )}
      </div>
      {children}
      {error && (
        <p
          className={cn("mt-3 text-xs", isTerminal ? "text-terminal-red" : "text-danger")}
          role="alert"
        >
          {error}
        </p>
      )}
      {actions && (
        <div className={cn("flex justify-end gap-2", actionsClassName ?? (isTerminal ? "mt-4" : "mt-6"))}>
          {actions}
        </div>
      )}
    </>
  );

  const panel = cn(
    "w-full border shadow-2xl",
    SIZES[size],
    isTerminal
      ? "rounded-lg border-terminal-border-strong bg-terminal-panel p-4"
      : "rounded-2xl border-border bg-surface p-6",
    panelClassName
  );

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (closeOnEscape && event.key === closeKey && onClose) {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  };

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center p-4",
        isTerminal ? "bg-overlay-strong" : "bg-overlay backdrop-blur-sm",
        overlayClassName
      )}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
      onKeyDown={handleKeyDown}
    >
      {onSubmit ? (
        <form
          onSubmit={onSubmit}
          className={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          {content}
        </form>
      ) : (
        <div
          className={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          {content}
        </div>
      )}
    </div>,
    document.body
  );
}
