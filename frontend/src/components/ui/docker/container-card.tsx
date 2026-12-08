"use client";

import { DockerContainer } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";
import { Dot } from "@/components/ui/feedback";
import {
  containerActionLabel,
  containerStateLabel,
  containerStateTone,
  DockerAction,
  isContainerActive,
} from "@/components/ui/docker/status";

interface ContainerCardProps {
  container: DockerContainer;
  busyAction: DockerAction | null;
  busy: boolean;
  onAction: (action: DockerAction) => void;
  onLogs: () => void;
  onDelete: () => void;
}

export default function ContainerCard({
  container,
  busyAction,
  busy,
  onAction,
  onLogs,
  onDelete,
}: ContainerCardProps) {
  const active = isContainerActive(container);

  return (
    <article className="flex flex-wrap items-start gap-3 border-b border-border-subtle px-4 py-3 transition-colors hover:bg-surface-hover md:px-6">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Dot
            tone={containerStateTone(container.state)}
            pulse={container.state === "restarting"}
          />
          <p
            className="truncate text-sm font-medium text-foreground"
            title={container.name}
          >
            {container.name}
          </p>
          <span className="shrink-0 text-[10px] uppercase tracking-wide text-subtle">
            {containerStateLabel(container.state)}
          </span>
        </div>
        <p
          className="mt-1 truncate font-mono text-[11px] text-muted"
          title={container.image}
        >
          {container.image}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-subtle" title={container.status}>
          {container.status}
          {container.ports && ` · ${container.ports}`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {active ? (
          <>
            <Button
              variant="secondary"
              size="xs"
              disabled={busy}
              onClick={() => onAction("stop")}
            >
              {busyAction === "stop"
                ? containerActionLabel("stop")
                : TEXT.docker.actions.stop}
            </Button>
            <Button
              variant="secondary"
              size="xs"
              disabled={busy}
              onClick={() => onAction("restart")}
            >
              {busyAction === "restart"
                ? containerActionLabel("restart")
                : TEXT.docker.actions.restart}
            </Button>
          </>
        ) : (
          <Button
            variant="secondary"
            size="xs"
            disabled={busy}
            onClick={() => onAction("start")}
          >
            {busyAction === "start"
              ? containerActionLabel("start")
              : TEXT.docker.actions.start}
          </Button>
        )}
        <Button variant="ghost" size="xs" onClick={onLogs}>
          {TEXT.docker.actions.logs}
        </Button>
        <Button variant="dangerGhost" size="xs" onClick={onDelete}>
          {TEXT.docker.actions.delete}
        </Button>
      </div>
    </article>
  );
}
