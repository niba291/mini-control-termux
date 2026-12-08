"use client";

import { DockerContainer } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";
import { Dialog } from "@/components/ui/overlays";
import { isContainerActive } from "@/components/ui/docker/status";

interface ContainerDeleteDialogProps {
  container: DockerContainer | null;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ContainerDeleteDialog({
  container,
  busy,
  error,
  onConfirm,
  onCancel,
}: ContainerDeleteDialogProps) {
  return (
    <Dialog
      open={!!container}
      title={container ? TEXT.docker.deleteTitle(container.name) : ""}
      onClose={onCancel}
      closeOnEscape
      error={error}
      actions={
        <>
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {TEXT.common.cancel}
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={busy}
            onClick={onConfirm}
          >
            {TEXT.common.delete}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">{TEXT.docker.deleteWarning}</p>
      {container && isContainerActive(container) && (
        <p className="mt-2 text-xs text-danger">{TEXT.docker.deleteRunning}</p>
      )}
    </Dialog>
  );
}
