"use client";

import { useState, type FormEvent } from "react";
import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";
import { Dialog } from "@/components/ui/overlays";
import { Input, Textarea } from "@/components/ui/inputs";
import { useCronTasks } from "@/hooks/use-cron-tasks";

interface CronTaskCreateDialogProps {
  open: boolean;
  onClose: () => void;
}

export default function CronTaskCreateDialog({
  open,
  onClose,
}: CronTaskCreateDialogProps) {
  const { createTask } = useCronTasks();
  const [name, setName] = useState("");
  const [schedule, setSchedule] = useState("*/5 * * * *");
  const [command, setCommand] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await createTask({ name, schedule, command });
      setName("");
      setSchedule("*/5 * * * *");
      setCommand("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : TEXT.cron.errors.create);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      title={TEXT.cron.createTitle}
      titleId="cron-create-title"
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
            {busy ? TEXT.common.saving : TEXT.common.create}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <label className="block text-sm text-muted-strong" htmlFor="cron-name">
            {TEXT.label.name}
          </label>
          <Input
            id="cron-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="backup-daily"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-sm text-muted-strong" htmlFor="cron-schedule">
            {TEXT.cron.schedule}
          </label>
          <Input
            id="cron-schedule"
            value={schedule}
            onChange={(event) => setSchedule(event.target.value)}
            placeholder={TEXT.cron.schedulePlaceholder}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-sm text-muted-strong" htmlFor="cron-command">
            {TEXT.cron.command}
          </label>
          <Textarea
            id="cron-command"
            value={command}
            onChange={(event) => setCommand(event.target.value)}
            placeholder={TEXT.cron.commandPlaceholder}
            rows={3}
          />
        </div>
      </div>
    </Dialog>
  );
}
