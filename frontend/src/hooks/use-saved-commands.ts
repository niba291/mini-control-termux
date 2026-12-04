/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useEffect, useMemo, useState } from "react";
import { TEXT } from "@/config/texts";
import {
  createSavedCommand,
  getSavedCommandVariables,
  readSavedCommands,
  resolveSavedCommand,
  SavedCommand,
  writeSavedCommands,
} from "@/utils/saved-commands";

export interface SaveDraft {
  id?: string;
  name: string;
  command: string;
  arguments: string;
  description: string;
}

export interface ParameterizingCommand {
  item: SavedCommand;
  action: "run" | "input";
  values: Record<string, string>;
  variables: string[];
}

interface UseSavedCommandsOptions {
  isRunning: boolean;
  runCommand: (command: string) => void | Promise<void>;
  fillInput: (value: string) => void;
  reportError: (message: string) => void;
  onSaved: () => void;
}

export function useSavedCommands({
  isRunning,
  runCommand,
  fillInput,
  reportError,
  onSaved,
}: UseSavedCommandsOptions) {
  const [savedCommands, setSavedCommands] = useState<SavedCommand[]>([]);
  const [savedSearch, setSavedSearch] = useState("");
  const [saving, setSaving] = useState<SaveDraft | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [parameterizing, setParameterizing] =
    useState<ParameterizingCommand | null>(null);

  useEffect(() => {
    setSavedCommands(readSavedCommands());
  }, []);

  const filteredSaved = useMemo(() => {
    const query = savedSearch.trim().toLowerCase();
    if (!query) return savedCommands;
    return savedCommands.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        item.command.toLowerCase().includes(query) ||
        item.arguments.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query)
    );
  }, [savedCommands, savedSearch]);

  const persistSaved = (items: SavedCommand[]) => {
    setSavedCommands(items);
    writeSavedCommands(items);
  };

  const openSaveDialog = (command = "", existing?: SavedCommand) => {
    setSaveError(null);
    setSaving(
      existing
        ? {
            id: existing.id,
            name: existing.name,
            command: existing.command,
            arguments: existing.arguments,
            description: existing.description,
          }
        : {
            name: "",
            command: command.trim(),
            arguments: "",
            description: "",
          }
    );
  };

  const closeSaveDialog = () => {
    setSaving(null);
    setSaveError(null);
  };

  const handleSaveSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!saving) return;

    const name = saving.name.trim();
    const command = saving.command.trim();

    if (!name) {
      setSaveError(TEXT.terminal.errors.emptyName);
      return;
    }
    if (!command) {
      setSaveError(TEXT.terminal.errors.emptyCommand);
      return;
    }

    const duplicate = savedCommands.some(
      (item) =>
        item.id !== saving.id &&
        item.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      setSaveError(TEXT.terminal.errors.duplicateName);
      return;
    }

    let next: SavedCommand[];
    if (saving.id) {
      next = savedCommands.map((item) =>
        item.id === saving.id
          ? {
              ...item,
              name,
              command,
              arguments: saving.arguments.trim(),
              description: saving.description.trim(),
              updatedAt: Date.now(),
            }
          : item
      );
    } else {
      next = [
        createSavedCommand({
          name,
          command,
          arguments: saving.arguments,
          description: saving.description,
        }),
        ...savedCommands,
      ];
    }

    persistSaved(next);
    setSaving(null);
    setSaveError(null);
    onSaved();
  };

  const handleDeleteSaved = (id: string) => {
    persistSaved(savedCommands.filter((item) => item.id !== id));
    setDeleteId(null);
  };

  const handleRunSaved = (item: SavedCommand) => {
    if (isRunning) {
      reportError(TEXT.terminal.runningWarning);
      return;
    }
    requestSavedCommand(item, "run");
  };

  const handleUseSaved = (item: SavedCommand) => {
    requestSavedCommand(item, "input");
  };

  const requestSavedCommand = (
    item: SavedCommand,
    action: "run" | "input"
  ) => {
    const variables = getSavedCommandVariables(item);
    if (variables.length > 0) {
      setParameterizing({
        item,
        action,
        variables,
        values: Object.fromEntries(variables.map((name) => [name, ""])),
      });
      setDeleteId(null);
      return;
    }
    finishSavedCommand(item, action, {});
  };

  const finishSavedCommand = (
    item: SavedCommand,
    action: "run" | "input",
    values: Record<string, string>
  ) => {
    const command = resolveSavedCommand(item, values);
    if (action === "run") {
      setParameterizing(null);
      setDeleteId(null);
      void runCommand(command);
      return;
    }

    const value = command.includes("\n")
      ? command.replace(/\n+/g, " ; ")
      : command;
    fillInput(value);
    setParameterizing(null);
  };

  const handleParameterSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!parameterizing) return;
    finishSavedCommand(
      parameterizing.item,
      parameterizing.action,
      parameterizing.values
    );
  };

  return {
    savedCommands,
    savedSearch,
    setSavedSearch,
    filteredSaved,
    saving,
    setSaving,
    saveError,
    deleteId,
    setDeleteId,
    parameterizing,
    setParameterizing,
    openSaveDialog,
    closeSaveDialog,
    handleSaveSubmit,
    handleDeleteSaved,
    handleRunSaved,
    handleUseSaved,
    handleParameterSubmit,
  };
}
