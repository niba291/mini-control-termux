"use client";

import {
  ChangeEvent,
  FormEvent,
  RefObject,
} from "react";
import { FileEntry } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { formatBytes } from "@/utils/media";
import { Button } from "@/components/ui/buttons";
import { Dialog } from "@/components/ui/overlays";
import { Input } from "@/components/ui/inputs";

interface NameDialogProps {
  open: boolean;
  title: string;
  placeholder?: string;
  name: string;
  error: string | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onNameChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}

export function NameDialog({
  open,
  title,
  placeholder,
  name,
  error,
  inputRef,
  onNameChange,
  onSubmit,
  onCancel,
}: NameDialogProps) {
  return (
    <Dialog
      open={open}
      title={title}
      onSubmit={onSubmit}
      error={error}
      actions={
        <>
          <Button variant="ghost" size="md" pill onClick={onCancel}>
            {TEXT.button.cancel}
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            pill
            disabled={!name.trim()}
          >
            {TEXT.button.create}
          </Button>
        </>
      }
    >
      <Input
        ref={inputRef}
        autoFocus
        value={name}
        onChange={(event) => onNameChange(event.target.value)}
        placeholder={placeholder}
      />
    </Dialog>
  );
}

interface UploadDialogProps {
  open: boolean;
  error: string | null;
  files: File[];
  inputRef: RefObject<HTMLInputElement | null>;
  onFilesChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onSubmit: () => void;
  onCancel: () => void;
}

export function UploadDialog({
  open,
  error,
  files,
  inputRef,
  onFilesChange,
  onSubmit,
  onCancel,
}: UploadDialogProps) {
  return (
    <Dialog
      open={open}
      title={TEXT.modal.uploadFile}
      error={error}
      actions={
        <>
          <Button variant="ghost" size="md" pill onClick={onCancel}>
            {TEXT.button.cancel}
          </Button>
          <Button
            variant="primary"
            size="md"
            pill
            onClick={onSubmit}
            disabled={files.length === 0}
          >
            {TEXT.button.upload}
          </Button>
        </>
      }
    >
      <Input
        ref={inputRef}
        variant="file"
        type="file"
        multiple
        onChange={onFilesChange}
      />
      {files.length > 0 && (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-muted truncate">
            📄{" "}
            {files.length === 1
              ? `${files[0].name} (${formatBytes(files[0].size)})`
              : TEXT.message.filesSelected(files.length)}
          </p>
        </div>
      )}
    </Dialog>
  );
}

interface RenameDialogProps {
  entry: FileEntry | null;
  name: string;
  error: string | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onNameChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}

export function RenameDialog({
  entry,
  name,
  error,
  inputRef,
  onNameChange,
  onSubmit,
  onCancel,
}: RenameDialogProps) {
  return (
    <Dialog
      open={!!entry}
      title={TEXT.modal.rename}
      onSubmit={onSubmit}
      error={error}
      actions={
        <>
          <Button variant="ghost" size="md" pill onClick={onCancel}>
            {TEXT.button.cancel}
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            pill
            disabled={!name.trim()}
          >
            {TEXT.button.rename}
          </Button>
        </>
      }
    >
      <Input
        ref={inputRef}
        autoFocus
        value={name}
        onChange={(event) => onNameChange(event.target.value)}
      />
    </Dialog>
  );
}

interface DeleteDialogProps {
  entries: FileEntry[] | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DeleteDialog({
  entries,
  onConfirm,
  onCancel,
}: DeleteDialogProps) {
  const title = !entries || entries.length === 0
    ? ""
    : entries.length === 1
      ? TEXT.modal.confirmDelete(entries[0].name)
      : TEXT.modal.confirmDeleteMany(entries.length);

  return (
    <Dialog
      open={!!entries && entries.length > 0}
      title={title}
      titleClassName="mb-2"
      actions={
        <>
          <Button variant="ghost" size="md" pill onClick={onCancel}>
            {TEXT.button.cancel}
          </Button>
          <Button variant="danger" size="md" pill onClick={onConfirm}>
            {TEXT.button.delete}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">{TEXT.message.cannotUndo}</p>
    </Dialog>
  );
}
