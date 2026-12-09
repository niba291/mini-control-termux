"use client";

import { ProcessInfo } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";
import { Dialog } from "@/components/ui/overlays";

export type ProcessAction = "stop" | "kill";

interface ProcessActionDialogProps {
  process: ProcessInfo | null;
  busy: ProcessAction | null;
  error: string | null;
  onAction: (action: ProcessAction) => void;
  onCancel: () => void;
}

export default function ProcessActionDialog({
  process,
  busy,
  error,
  onAction,
  onCancel,
}: ProcessActionDialogProps) {
  return (
    <Dialog
      open={!!process}
      title={
        process
          ? TEXT.processes.deleteTitle(process.name, process.pid)
          : ""
      }
      onClose={onCancel}
      closeOnEscape
      error={error}
      actions={
        <>
          <Button
            variant="secondary"
            size="sm"
            disabled={!!busy}
            onClick={onCancel}
          >
            {TEXT.common.cancel}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!!busy}
            onClick={() => onAction("stop")}
          >
            {busy === "stop"
              ? TEXT.processes.actions.stopping
              : TEXT.processes.actions.stop}
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={!!busy}
            onClick={() => onAction("kill")}
          >
            {busy === "kill"
              ? TEXT.processes.actions.killing
              : TEXT.processes.actions.kill}
          </Button>
        </>
      }
    >
      {process && (
        <>
          <p className="text-sm text-muted">
            {TEXT.processes.deleteWarning}
          </p>
          <dl className="mt-3 space-y-1 rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs">
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-subtle">
                {TEXT.processes.columns.pid}
              </dt>
              <dd className="font-mono text-foreground">{process.pid}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-subtle">
                {TEXT.processes.columns.command}
              </dt>
              <dd
                className="min-w-0 truncate font-mono text-muted"
                title={process.cmdline}
              >
                {process.cmdline}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-danger">
            {TEXT.processes.deleteCritical}
          </p>
          <p className="mt-1 text-[11px] text-subtle">
            {TEXT.processes.deleteHint}
          </p>
        </>
      )}
    </Dialog>
  );
}
