"use client";

import { useEffect, useRef, useState } from "react";
import { TEXT } from "@/config/texts";
import { useTerminalHistory } from "@/hooks/use-terminal-history";
import { useTerminalSession } from "@/hooks/use-terminal-session";
import { useTerminalSuggestions } from "@/hooks/use-terminal-suggestions";
import { useSavedCommands } from "@/hooks/use-saved-commands";
import { useSettings } from "@/hooks/use-settings";
import { matchesShortcut } from "@/config/shortcuts";
import TerminalHeader from "@/components/ui/terminal/terminal-header";
import TerminalCommandPanel from "@/components/ui/terminal/terminal-command-panel";
import TerminalOutput from "@/components/ui/terminal/terminal-output";
import TerminalInput from "@/components/ui/terminal/terminal-input";
import TerminalSaveDialog from "@/components/ui/terminal/terminal-save-dialog";
import TerminalParametersDialog from "@/components/ui/terminal/terminal-parameters-dialog";

interface TerminalProps {
  cwd?: string;
}

export default function Terminal({ cwd }: TerminalProps) {
  const [input, setInput] = useState("");
  const [atBottom, setAtBottom] = useState(true);
  const [commandsOpen, setCommandsOpen] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const afterStartRef = useRef<(command: string) => void>(() => {});
  const afterClearRef = useRef<() => void>(() => {});

  const history = useTerminalHistory();
  const { settings, shortcuts } = useSettings();
  const closeCombo = shortcuts["close"] ?? "Escape";
  const historyUpCombo = shortcuts["terminal:historyUp"] ?? "ArrowUp";
  const historyDownCombo = shortcuts["terminal:historyDown"] ?? "ArrowDown";
  const saveCombo = shortcuts["terminal:save"] ?? "Ctrl+S";
  const clearCombo = shortcuts["terminal:clear"] ?? "Ctrl+L";
  const stopCombo = shortcuts["terminal:stop"] ?? "Ctrl+C";
  const autocompleteCombo = shortcuts["terminal:autocomplete"] ?? "Tab";

  const session = useTerminalSession({
    cwd,
    onCommandStart: (command) => afterStartRef.current(command),
    onCleared: () => afterClearRef.current(),
  });

  const saved = useSavedCommands({
    isRunning: !!session.activeService,
    runCommand: session.runCommand,
    fillInput: (value) => {
      setInput(value);
      setCommandsOpen(false);
      setShowSuggestions(false);
      history.resetHistoryIndex();
      inputRef.current?.focus();
    },
    reportError: session.reportError,
    onSaved: () => setCommandsOpen(true),
  });

  const {
    suggestions,
    suggestionsVisible,
    setShowSuggestions,
    suggestIndex,
    setSuggestIndex,
    acceptSuggestion,
  } = useTerminalSuggestions({
    input,
    history: history.history,
    savedCommands: saved.savedCommands,
    activeService: session.activeService,
    sessionCwd: session.sessionCwd,
    setInput,
    onUseSaved: saved.handleUseSaved,
    focusInput: () => inputRef.current?.focus(),
    resetHistoryIndex: history.resetHistoryIndex,
  });

  useEffect(() => {
    afterStartRef.current = (command) => {
      history.pushHistory(command);
      setInput("");
      setCommandsOpen(false);
      setShowSuggestions(false);
      history.resetHistoryIndex();
    };
    afterClearRef.current = () => {
      setAtBottom(true);
      inputRef.current?.focus();
    };
  });

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!atBottom) return;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [session.commands, atBottom]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAtBottom(distance < 40);
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    setAtBottom(true);
  };

  const handleInputChange = (value: string) => {
    setInput(value);
    history.resetHistoryIndex();
    setShowSuggestions(true);
    setSuggestIndex(0);
  };

  const handleKeyDown = async (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (suggestionsVisible) {
      if (event.key === historyDownCombo) {
        event.preventDefault();
        setSuggestIndex((index) => (index + 1) % suggestions.length);
        return;
      }
      if (event.key === historyUpCombo) {
        event.preventDefault();
        setSuggestIndex(
          (index) => (index - 1 + suggestions.length) % suggestions.length
        );
        return;
      }
      if (event.key === autocompleteCombo) {
        event.preventDefault();
        acceptSuggestion(suggestions[suggestIndex] ?? suggestions[0]);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setShowSuggestions(false);
        return;
      }
    }

    if (event.key === closeCombo && commandsOpen) {
      event.preventDefault();
      setCommandsOpen(false);
      return;
    }

    if (
      settings.terminalShortcuts &&
      matchesShortcut(event, saveCombo)
    ) {
      event.preventDefault();
      saved.openSaveDialog(input);
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      const command = input.trim();
      if (!command) return;
      if (session.activeService) {
        session.reportError(
          "Hay un comando en ejecución. Espera a que termine o pulsa Ctrl+C."
        );
        return;
      }
      await session.runCommand(command);
      return;
    }

    if (event.key === historyUpCombo) {
      event.preventDefault();
      const value = history.recall("up");
      if (value !== null) setInput(value);
      return;
    }

    if (event.key === historyDownCombo) {
      event.preventDefault();
      const value = history.recall("down");
      if (value !== null) setInput(value);
      return;
    }

    if (
      settings.terminalShortcuts &&
      matchesShortcut(event, clearCombo)
    ) {
      event.preventDefault();
      session.clear();
      return;
    }

    if (
      settings.terminalShortcuts &&
      matchesShortcut(event, stopCombo)
    ) {
      if (session.activeService) {
        event.preventDefault();
        await session.stop();
      }
    }
  };

  return (
    <div
      className="relative flex flex-col h-full min-h-0 bg-terminal-bg overflow-hidden"
      onClick={(event) => {
        if (!window.getSelection()?.toString()) {
          const target = event.target as HTMLElement;
          if (
            target.closest(
              "button, input, textarea, select, [contenteditable='true'], [role='dialog']"
            )
          ) {
            return;
          }
          inputRef.current?.focus();
        }
      }}
    >
      <TerminalHeader
        displayCwd={session.displayCwd}
        activeService={session.activeService}
        error={session.error}
        commandsOpen={commandsOpen}
        canClear={session.commands.length > 0}
        onToggleCommands={() => setCommandsOpen((value) => !value)}
        onClear={session.clear}
        onStop={session.stop}
      />

      <TerminalCommandPanel
        open={commandsOpen}
        onClose={() => setCommandsOpen(false)}
        savedSearch={saved.savedSearch}
        onSavedSearchChange={saved.setSavedSearch}
        savedCommands={saved.savedCommands}
        filteredSaved={saved.filteredSaved}
        deleteId={saved.deleteId}
        activeService={session.activeService}
        onSaveCurrent={() => saved.openSaveDialog(input)}
        onRunSaved={saved.handleRunSaved}
        onUseSaved={saved.handleUseSaved}
        onEditSaved={(item) => saved.openSaveDialog(item.command, item)}
        onRequestDelete={saved.setDeleteId}
        onCancelDelete={() => saved.setDeleteId(null)}
        onDeleteSaved={saved.handleDeleteSaved}
      />

      <TerminalOutput
        commands={session.commands}
        scrollRef={scrollRef}
        atBottom={atBottom}
        onScroll={handleScroll}
        onScrollToBottom={scrollToBottom}
      />

      <TerminalInput
        input={input}
        inputRef={inputRef}
        disabled={!!session.activeService}
        placeholder={
          session.activeService
            ? TEXT.terminal.commandRunningPlaceholder
            : TEXT.terminal.commandPlaceholder
        }
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          window.setTimeout(() => setShowSuggestions(false), 120);
        }}
        suggestions={suggestions}
        suggestionsVisible={suggestionsVisible}
        suggestIndex={suggestIndex}
        onSuggestIndexChange={setSuggestIndex}
        onAcceptSuggestion={acceptSuggestion}
      />

      <TerminalSaveDialog
        saving={saved.saving}
        saveError={saved.saveError}
        onClose={saved.closeSaveDialog}
        onSubmit={saved.handleSaveSubmit}
        onChange={(patch) =>
          saved.setSaving((current) =>
            current ? { ...current, ...patch } : current
          )
        }
      />

      <TerminalParametersDialog
        parameterizing={saved.parameterizing}
        onClose={() => saved.setParameterizing(null)}
        onSubmit={saved.handleParameterSubmit}
        onValueChange={(name, value) =>
          saved.setParameterizing((current) =>
            current
              ? {
                  ...current,
                  values: { ...current.values, [name]: value },
                }
              : current
          )
        }
      />
    </div>
  );
}
