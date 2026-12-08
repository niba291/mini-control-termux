"use client";

import { useState } from "react";
import {
  DockerContainer,
  removeDockerContainer,
  restartDockerContainer,
  startDockerContainer,
  stopDockerContainer,
} from "@/utils/api";
import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";
import { EmptyState, ErrorState } from "@/components/ui/feedback";
import {
  ContainerCard,
  ContainerDeleteDialog,
  ContainerLogsDialog,
  DockerAction,
  DockerComposeDialog,
  isContainerActive,
} from "@/components/ui/docker";
import { useDockerContainers } from "@/hooks/use-docker-containers";

export default function DockerPanel() {
  const { containers, loading, error, reload } = useDockerContainers();
  const [pending, setPending] = useState<{
    id: string;
    action: DockerAction;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [logsFor, setLogsFor] = useState<DockerContainer | null>(null);
  const [deleting, setDeleting] = useState<DockerContainer | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);

  const runAction = async (container: DockerContainer, action: DockerAction) => {
    setPending({ id: container.id, action });
    setActionError(null);

    try {
      if (action === "start") await startDockerContainer(container.id);
      else if (action === "stop") await stopDockerContainer(container.id);
      else await restartDockerContainer(container.id);

      await reload(true);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : TEXT.docker.errors.action
      );
    } finally {
      setPending(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;

    setDeleteBusy(true);
    setDeleteError(null);

    try {
      await removeDockerContainer(deleting.id, isContainerActive(deleting));
      setDeleting(null);
      await reload(true);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : TEXT.docker.errors.delete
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
            {TEXT.docker.title}
          </h1>
          <p className="mt-0.5 text-[11px] text-subtle">
            {loading
              ? TEXT.docker.loading
              : `${TEXT.docker.count(containers.length)} · ${TEXT.docker.autoRefresh}`}
          </p>
        </div>
        <Button variant="primary" size="xs" onClick={() => setComposeOpen(true)}>
          + {TEXT.docker.compose.create}
        </Button>
        <Button
          variant="secondary"
          size="xs"
          className="ml-auto"
          disabled={loading}
          onClick={() => void reload()}
        >
          ↻ {TEXT.docker.refresh}
        </Button>
      </header>

      {actionError && (
        <div
          className="flex items-center gap-3 border-b border-danger-border bg-danger-soft px-4 py-2 text-xs text-danger md:px-6"
          role="alert"
        >
          <span className="min-w-0 flex-1">{actionError}</span>
          <Button
            variant="dangerGhost"
            size="xs"
            onClick={() => setActionError(null)}
          >
            {TEXT.common.close}
          </Button>
        </div>
      )}

      <div className="flex-1 overflow-auto">
        {error && containers.length === 0 ? (
          <ErrorState message={error} onRetry={() => void reload()} />
        ) : loading && containers.length === 0 ? (
          <EmptyState>{TEXT.docker.loading}</EmptyState>
        ) : containers.length === 0 ? (
          <EmptyState>
            {TEXT.docker.empty}
            <span className="mt-1 block text-xs">
              {TEXT.docker.emptyHint}
            </span>
          </EmptyState>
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
            {containers.map((container) => (
              <ContainerCard
                key={container.id}
                container={container}
                busy={pending?.id === container.id}
                busyAction={
                  pending?.id === container.id ? pending.action : null
                }
                onAction={(action) => void runAction(container, action)}
                onLogs={() => setLogsFor(container)}
                onDelete={() => {
                  setDeleteError(null);
                  setDeleting(container);
                }}
              />
            ))}
          </div>
        )}
      </div>

      {logsFor && (
        <ContainerLogsDialog
          container={logsFor}
          onClose={() => setLogsFor(null)}
        />
      )}

      <ContainerDeleteDialog
        container={deleting}
        busy={deleteBusy}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          setDeleteError(null);
          setDeleting(null);
        }}
      />

      <DockerComposeDialog
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        onCreated={() => void reload(true)}
      />
    </div>
  );
}
