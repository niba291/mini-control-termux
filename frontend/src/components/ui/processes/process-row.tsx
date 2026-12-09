"use client";

import { ProcessInfo } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { cn } from "@/utils/cn";
import { Dot } from "@/components/ui/feedback";
import {
  processStateLabel,
  processStateTone,
} from "@/components/ui/processes/process-state";

export const PROCESS_GRID_COLUMNS =
  "grid-cols-[4rem_minmax(0,1fr)_auto] gap-x-2 md:grid-cols-[4.5rem_minmax(0,12rem)_8rem_4.5rem_minmax(0,1fr)] md:gap-x-3";

interface ProcessRowProps {
  process: ProcessInfo;
}

export default function ProcessRow({ process }: ProcessRowProps) {
  const stateLabel = processStateLabel(process.state);

  return (
    <article
      className={cn(
        "grid items-center border-b border-border-subtle px-4 py-2 transition-colors hover:bg-surface-hover md:px-6",
        PROCESS_GRID_COLUMNS
      )}
    >
      <span
        className="font-mono text-[11px] tabular-nums text-subtle"
        title={`${TEXT.processes.columns.pid} ${process.pid}`}
      >
        {process.pid}
      </span>
      <span
        className="truncate text-sm text-foreground"
        title={process.name}
      >
        {process.name}
      </span>
      <span
        className="flex min-w-0 items-center gap-1.5 text-[11px] text-subtle"
        title={stateLabel}
      >
        <Dot tone={processStateTone(process.state)} />
        <span className="truncate">{stateLabel}</span>
      </span>
      <span
        className="hidden font-mono text-[11px] tabular-nums text-subtle md:block"
        title={`${TEXT.processes.columns.ppid} ${process.ppid}`}
      >
        {process.ppid}
      </span>
      <span
        className="col-span-3 min-w-0 truncate font-mono text-[11px] text-muted md:col-span-1"
        title={process.cmdline}
      >
        {process.cmdline}
      </span>
    </article>
  );
}
