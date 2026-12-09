"use client";

import { useMemo, useState } from "react";
import {
  killProcess,
  ProcessInfo,
  stopProcess,
} from "@/utils/api";
import { TEXT } from "@/config/texts";
import { cn } from "@/utils/cn";
import { Button } from "@/components/ui/buttons";
import { EmptyState, ErrorState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/inputs";
import {
  PROCESS_GRID_COLUMNS,
  ProcessAction,
  ProcessActionDialog,
  ProcessRow,
} from "@/components/ui/processes";
import { useProcesses } from "@/hooks/use-processes";

export default function ProcessesPanel() {
  const { processes, loading, error, reload } = useProcesses();
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState<ProcessInfo | null>(null);
  const [action, setAction] = useState<ProcessAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const runAction = async (next: ProcessAction) => {
    if (!deleting) return;

    setAction(next);
    setActionError(null);

    try {
      if (next === "stop") await stopProcess(deleting.pid);
      else await killProcess(deleting.pid);

      setDeleting(null);
      await reload(true);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : next === "stop"
            ? TEXT.processes.errors.stop
            : TEXT.processes.errors.kill
      );
    } finally {
      setAction(null);
    }
  };

  const query = search.trim().toLowerCase();
  const pidQuery = /^\d+$/.test(query) ? query : null;
  const filtered = useMemo(() => {
    if (!query) return processes;

    if (pidQuery) {
      return processes.filter((process) => String(process.pid) === pidQuery);
    }

    return processes.filter(
      (process) =>
        process.name.toLowerCase().includes(query) ||
        process.cmdline.toLowerCase().includes(query)
    );
  }, [processes, query, pidQuery]);

  const summary =
    loading && processes.length === 0
      ? TEXT.processes.loading
      : query
        ? `${TEXT.processes.filtered(filtered.length, processes.length)} · ${TEXT.processes.autoRefresh}`
        : `${TEXT.processes.count(processes.length)} · ${TEXT.processes.autoRefresh}`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 md:px-6">
        <div className="min-w-0">
          <h1 className="text-sm font-medium text-foreground">
            {TEXT.processes.title}
          </h1>
          <p className="mt-0.5 text-[11px] text-subtle">{summary}</p>
        </div>
        <Button
          variant="secondary"
          size="xs"
          className="ml-auto"
          disabled={loading}
          onClick={() => void reload()}
        >
          ↻ {TEXT.processes.refresh}
        </Button>
      </header>

      <div className="border-b border-border px-4 py-2 md:px-6">
        <div className="relative max-w-md">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-subtle">
            🔍
          </span>
          <Input
            variant="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={TEXT.processes.searchPlaceholder}
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {error && processes.length === 0 ? (
          <ErrorState message={error} onRetry={() => void reload()} />
        ) : loading && processes.length === 0 ? (
          <EmptyState>{TEXT.processes.loading}</EmptyState>
        ) : processes.length === 0 ? (
          <EmptyState>{TEXT.processes.empty}</EmptyState>
        ) : (
          <div className="min-h-full">
            {error && (
              <div
                className="border-b border-danger-border bg-danger-soft px-4 py-2 text-xs text-danger md:px-6"
                role="alert"
              >
                {error}
              </div>
            )}
            <div
              className={cn(
                "sticky top-0 z-10 hidden border-b border-border bg-surface-muted px-4 py-2 text-[10px] font-medium uppercase tracking-wide text-subtle md:grid md:px-6",
                PROCESS_GRID_COLUMNS
              )}
            >
              <span>{TEXT.processes.columns.pid}</span>
              <span>{TEXT.processes.columns.name}</span>
              <span>{TEXT.processes.columns.state}</span>
              <span>{TEXT.processes.columns.ppid}</span>
              <span>{TEXT.processes.columns.command}</span>
              <span>{TEXT.processes.columns.actions}</span>
            </div>
            {filtered.length === 0 ? (
              <EmptyState size="sm">
                {TEXT.processes.noResults(search)}
              </EmptyState>
            ) : (
              filtered.map((process) => (
                <ProcessRow
                  key={process.pid}
                  process={process}
                  busy={action !== null && deleting?.pid === process.pid}
                  onDelete={(selected) => {
                    setActionError(null);
                    setDeleting(selected);
                  }}
                />
              ))
            )}
          </div>
        )}
      </div>

      <ProcessActionDialog
        process={deleting}
        busy={action}
        error={actionError}
        onAction={(next) => void runAction(next)}
        onCancel={() => {
          setActionError(null);
          setDeleting(null);
        }}
      />
    </div>
  );
}
