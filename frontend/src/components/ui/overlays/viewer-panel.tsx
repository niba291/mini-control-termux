"use client";

import { ReactNode } from "react";
import { cn } from "@/utils/cn";

interface ViewerPanelProps {
  title: string;
  path?: string;
  icon?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
  footerClassName?: string;
}

export default function ViewerPanel({
  title,
  path,
  icon,
  actions,
  footer,
  children,
  className,
  headerClassName,
  bodyClassName,
  footerClassName,
}: ViewerPanelProps) {
  return (
    <div
      className={cn(
        "flex flex-col h-full border border-border rounded-lg bg-surface overflow-hidden shadow-sm flex-1",
        className
      )}
    >
      <header
        className={cn(
          "px-4 py-3 border-b border-border bg-surface-muted flex items-center justify-between gap-3",
          headerClassName
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          {icon && <span className="text-subtle select-none">{icon}</span>}
          <span
            className="font-mono text-sm text-foreground truncate"
            title={path ?? title}
          >
            {title}
          </span>
        </div>
        {actions}
      </header>
      <div className={cn("flex-1 min-h-0", bodyClassName)}>
        {children}
      </div>
      {footer && (
        <footer
          className={cn(
            "px-4 py-2 border-t border-border bg-surface-muted flex justify-between items-center text-xs",
            footerClassName
          )}
        >
          {footer}
        </footer>
      )}
    </div>
  );
}
