"use client";

import { CronTask } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";
import { Dialog } from "@/components/ui/overlays";

interface CronTaskDeleteDialogProps {
  task: CronTask | null;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function CronTaskDeleteDialog({
  task,
  busy,
  error,
  onConfirm,
  onCancel,
}: CronTaskDeleteDialogProps) {
  return (
    <Dialog
      open={!!task}
      title={task ? TEXT.cron.deleteTitle(task.name) : ""}
      onClose={onCancel}
      closeOnEscape
      error={error}
      actions={
        <>
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {TEXT.common.cancel}
          </Button>
          <Button variant="danger" size="sm" disabled={busy} onClick={onConfirm}>
            {TEXT.common.delete}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">{TEXT.cron.deleteWarning}</p>
    </Dialog>
  );
}
