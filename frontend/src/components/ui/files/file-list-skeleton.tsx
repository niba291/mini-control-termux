"use client";

import { cn } from "@/utils/cn";

interface FileListSkeletonProps {
  viewMode?: "list" | "grid";
  rows?: number;
  className?: string;
}

export default function FileListSkeleton({
  viewMode = "list",
  rows = 8,
  className,
}: FileListSkeletonProps) {
  const items = Array.from({ length: rows });

  if (viewMode === "grid") {
    return (
      <div
        className={cn(
          "grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3",
          className
        )}
        aria-hidden="true"
      >
        {items.map((_, index) => (
          <div
            key={index}
            className="flex min-w-0 flex-col gap-2 rounded-md border border-border-subtle p-2.5"
          >
            <div className="aspect-4/3 w-full animate-pulse rounded bg-surface-active" />
            <div className="h-3 w-3/4 animate-pulse rounded bg-surface-active" />
            <div className="h-2.5 w-1/2 animate-pulse rounded bg-surface-active" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={className} aria-hidden="true">
      {items.map((_, index) => (
        <div
          key={index}
          className="grid grid-cols-[1fr_40px] items-center gap-3 border-b border-border-subtle px-4 py-2.5 md:grid-cols-[1fr_110px_190px_40px] md:gap-4"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="h-11 w-14 shrink-0 animate-pulse rounded bg-surface-active" />
            <div className="min-w-0 flex-1">
              <div className="h-3 w-2/3 animate-pulse rounded bg-surface-active" />
              <div className="mt-1 h-2.5 w-1/3 animate-pulse rounded bg-surface-active md:hidden" />
            </div>
          </div>
          <div className="hidden h-3 w-16 animate-pulse rounded bg-surface-active md:block" />
          <div className="hidden h-3 w-24 animate-pulse rounded bg-surface-active md:block" />
          <div className="mx-auto h-6 w-6 animate-pulse rounded bg-surface-active" />
        </div>
      ))}
    </div>
  );
}
