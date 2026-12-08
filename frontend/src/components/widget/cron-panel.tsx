"use client";

import { useState } from "react";
import { CronTask } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";
import { EmptyState, ErrorState } from "@/components/ui/feedback";
import {
  CronTaskCreateDialog,
  CronTaskDeleteDialog,
} from "@/components/ui/cron";
import { useCronTasks } from "@/hooks/use-cron-tasks";

export default function CronPanel() {
  const {
    tasks,
    loading,
    error,
    reload,
    removeTask,
  } = useCronTasks();
  const [createOpen, setCreateOpen] = useState(false);
  const [deleting, setDeleting] = useState<CronTask | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const confirmDelete = async () => {
    if (!deleting) return;

    setDeleteBusy(true);
    setDeleteError(null);

    try {
      await removeTask(deleting.name);
      setDeleting(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : TEXT.cron.errors.delete
      );
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 md:px-6">
        <div className="min-w-0">
          <h1 className="text-sm font-medium text-foreground">
            {TEXT.cron.title}
          </h1>
          <p className="mt-0.5 text-[11px] text-subtle">
            {loading
              ? TEXT.cron.loading
              : TEXT.cron.count(tasks.length)}
          </p>
        </div>
        <Button
          variant="secondary"
          size="xs"
          className="ml-auto"
          disabled={loading}
          onClick={() => void reload()}
        >
          ↻ {TEXT.cron.refresh}
        </Button>
        <Button variant="primary" size="xs" onClick={() => setCreateOpen(true)}>
          + {TEXT.cron.create}
        </Button>
      </header>

      {error && tasks.length === 0 ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : loading && tasks.length === 0 ? (
        <EmptyState>{TEXT.cron.loading}</EmptyState>
      ) : tasks.length === 0 ? (
        <EmptyState>
          {TEXT.cron.empty}
          <span className="mt-1 block text-xs">{TEXT.cron.emptyHint}</span>
        </EmptyState>
      ) : (
        <div className="flex-1 overflow-auto">
          {error && (
            <div
              className="border-b border-danger-border bg-danger-soft px-4 py-2 text-xs text-danger md:px-6"
              role="alert"
            >
              {error}
            </div>
          )}
          {tasks.map((task) => (
            <article
              key={task.name}
              className="flex flex-wrap items-start gap-3 border-b border-border-subtle px-4 py-3 transition-colors hover:bg-surface-hover md:px-6"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p
                    className="truncate text-sm font-medium text-foreground"
                    title={task.name}
                  >
                    {task.name}
                  </p>
                  <span className="shrink-0 rounded-full border border-border-control bg-surface-muted px-2 py-0.5 text-[10px] text-muted-strong">
                    {task.schedule}
                  </span>
                </div>
                <p
                  className="mt-1 truncate font-mono text-[11px] text-muted"
                  title={task.command}
                >
                  {task.command}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant="dangerGhost"
                  size="xs"
                  onClick={() => {
                    setDeleteError(null);
                    setDeleting(task);
                  }}
                >
                  {TEXT.cron.delete}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <CronTaskCreateDialog open={createOpen} onClose={() => setCreateOpen(false)} />

      <CronTaskDeleteDialog
        task={deleting}
        busy={deleteBusy}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          setDeleteError(null);
          setDeleting(null);
        }}
      />
    </div>
  );
}
