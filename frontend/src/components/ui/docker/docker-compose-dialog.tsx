"use client";

import { useState, type FormEvent } from "react";
import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";
import { Dialog } from "@/components/ui/overlays";
import { Input } from "@/components/ui/inputs";
import { createDockerCompose } from "@/utils/api";

interface DockerComposeDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export default function DockerComposeDialog({
  open,
  onClose,
  onCreated,
}: DockerComposeDialogProps) {
  const [composeFile, setComposeFile] = useState("docker-compose.yml");
  const [service, setService] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await createDockerCompose({
        compose_file: composeFile.trim(),
        service: service.trim() || undefined,
      });
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : TEXT.docker.errors.compose);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      title={TEXT.docker.compose.title}
      titleId="docker-compose-title"
      onClose={onClose}
      closeOnEscape
      error={error}
      onSubmit={handleSubmit}
      actions={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            {TEXT.common.cancel}
          </Button>
          <Button variant="primary" size="sm" disabled={busy}>
            {busy ? TEXT.docker.compose.creating : TEXT.docker.compose.create}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <label
            className="block text-sm text-muted-strong"
            htmlFor="docker-compose-file"
          >
            {TEXT.docker.compose.composeFile}
          </label>
          <Input
            id="docker-compose-file"
            value={composeFile}
            onChange={(event) => setComposeFile(event.target.value)}
            placeholder={TEXT.docker.compose.composeFilePlaceholder}
          />
        </div>
        <div className="space-y-1">
          <label
            className="block text-sm text-muted-strong"
            htmlFor="docker-compose-service"
          >
            {TEXT.docker.compose.service}
          </label>
          <Input
            id="docker-compose-service"
            value={service}
            onChange={(event) => setService(event.target.value)}
            placeholder={TEXT.docker.compose.servicePlaceholder}
          />
        </div>
      </div>
    </Dialog>
  );
}
