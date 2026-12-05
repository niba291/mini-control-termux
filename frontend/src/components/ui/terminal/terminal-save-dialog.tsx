"use client";

import { FormEvent } from "react";
import { TEXT } from "@/config/texts";
import { SaveDraft } from "@/hooks/use-saved-commands";
import { Button } from "@/components/ui/buttons";
import { Dialog } from "@/components/ui/overlays";
import { FormField } from "@/components/ui/inputs";
import { Input } from "@/components/ui/inputs";
import { Textarea } from "@/components/ui/inputs";

interface TerminalSaveDialogProps {
  saving: SaveDraft | null;
  saveError: string | null;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onChange: (patch: Partial<SaveDraft>) => void;
}

export default function TerminalSaveDialog({
  saving,
  saveError,
  onClose,
  onSubmit,
  onChange,
}: TerminalSaveDialogProps) {
  return (
    <Dialog
      open={!!saving}
      tone="terminal"
      title={saving?.id ? TEXT.terminal.editTitle : TEXT.terminal.saveTitle}
      titleId="saved-command-title"
      onClose={onClose}
      closeOnEscape
      onSubmit={onSubmit}
      error={saveError}
      actions={
        <>
          <Button theme="terminal" variant="ghost" size="xs" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" theme="terminal" variant="primary" size="xs">
            Guardar
          </Button>
        </>
      }
    >
      {saving && (
        <div className="space-y-3">
          <FormField label={TEXT.terminal.nameLabel} tone="terminal">
            <Input
              variant="terminal"
              className="mt-1"
              autoFocus
              value={saving.name}
              onChange={(event) => onChange({ name: event.target.value })}
              placeholder={TEXT.terminal.namePlaceholder}
            />
          </FormField>
          <FormField label={TEXT.terminal.commandScriptLabel} tone="terminal">
            <Textarea
              variant="terminal"
              className="mt-1"
              value={saving.command}
              onChange={(event) => onChange({ command: event.target.value })}
              rows={3}
              placeholder={TEXT.terminal.pythonPlaceholder}
            />
          </FormField>
          <FormField label={TEXT.terminal.argumentsLabel} tone="terminal">
            <Input
              variant="terminal"
              className="mt-1 font-mono"
              value={saving.arguments}
              onChange={(event) => onChange({ arguments: event.target.value })}
              placeholder={TEXT.terminal.argumentsPlaceholder}
            />
          </FormField>
          <p className="-mt-2 text-[10px] text-terminal-muted">
            {TEXT.terminal.variableHelp}
          </p>
          <FormField label={TEXT.terminal.descriptionLabel} tone="terminal">
            <Input
              variant="terminal"
              className="mt-1"
              value={saving.description}
              onChange={(event) =>
                onChange({ description: event.target.value })
              }
              placeholder={TEXT.terminal.optionalPlaceholder}
            />
          </FormField>
        </div>
      )}
    </Dialog>
  );
}
