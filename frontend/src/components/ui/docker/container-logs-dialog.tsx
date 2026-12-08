"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DockerContainer, getDockerContainerLogs } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";
import { Dialog } from "@/components/ui/overlays";

const LOG_LINES = 200;

interface ContainerLogsDialogProps {
  container: DockerContainer;
  onClose: () => void;
}

export default function ContainerLogsDialog({
  container,
  onClose,
}: ContainerLogsDialogProps) {
  const [logs, setLogs] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const preRef = useRef<HTMLPreElement>(null);

  const readLogs = useCallback(async () => {
    try {
      const result = await getDockerContainerLogs(container.id, LOG_LINES);
      setLogs(result.logs);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : TEXT.docker.errors.logs);
    } finally {
      setLoading(false);
    }
  }, [container.id]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const result = await getDockerContainerLogs(container.id, LOG_LINES);
        if (!active) return;
        setLogs(result.logs);
        setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : TEXT.docker.errors.logs);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [container.id]);

  useEffect(() => {
    const pre = preRef.current;
    if (pre) pre.scrollTop = pre.scrollHeight;
  }, [logs]);

  return (
    <Dialog
      open
      title={TEXT.docker.logsTitle(container.name)}
      onClose={onClose}
      closeOnEscape
      size="xl"
      actionsClassName="mt-3 items-center"
      actions={
        <>
          <span className="mr-auto text-[11px] text-subtle">
            {TEXT.docker.logsLines(LOG_LINES)}
          </span>
          <Button
            variant="ghost"
            size="xs"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              void readLogs();
            }}
          >
            {TEXT.docker.actions.refreshLogs}
          </Button>
          <Button variant="secondary" size="xs" onClick={onClose}>
            {TEXT.common.close}
          </Button>
        </>
      }
    >
      {error && (
        <p className="mb-2 text-xs text-danger" role="alert">
          {error}
        </p>
      )}
      <pre
        ref={preRef}
        className="max-h-[55vh] min-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-terminal-border bg-terminal-bg p-3 font-mono text-[11px] leading-relaxed text-terminal-text"
      >
        {loading && logs === null
          ? TEXT.docker.loadingLogs
          : logs && logs.length > 0
            ? logs
            : TEXT.docker.logsEmpty}
      </pre>
    </Dialog>
  );
}
