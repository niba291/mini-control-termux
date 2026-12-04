/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useEffect, useMemo, useState } from "react";
import { listFiles } from "@/utils/api";
import { ENV } from "@/config/env";
import { TEXT } from "@/config/texts";
import { COMMAND_CATALOG, PATH_COMMANDS } from "@/utils/commands";
import { SavedCommand } from "@/utils/saved-commands";
import { ServiceRecord } from "@/utils/terminal";
import { DirEntry, Suggestion } from "@/utils/terminal-types";

interface UseTerminalSuggestionsOptions {
  input: string;
  history: string[];
  savedCommands: SavedCommand[];
  activeService: ServiceRecord | null;
  sessionCwd?: string;
  setInput: (value: string) => void;
  onUseSaved: (item: SavedCommand) => void;
  focusInput: () => void;
  resetHistoryIndex: () => void;
}

export function useTerminalSuggestions({
  input,
  history,
  savedCommands,
  activeService,
  sessionCwd,
  setInput,
  onUseSaved,
  focusInput,
  resetHistoryIndex,
}: UseTerminalSuggestionsOptions) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestIndex, setSuggestIndex] = useState(0);
  const [dirEntries, setDirEntries] = useState<DirEntry[]>([]);

  useEffect(() => {
    setSuggestIndex(0);
  }, [input]);

  useEffect(() => {
    const raw = input.replace(/^\s+/, "");
    if (!raw) {
      setDirEntries([]);
      return;
    }

    const tokens = raw.split(/\s+/);
    const command = tokens[0];
    const endsWithSpace = /\s$/.test(input);

    if (
      !PATH_COMMANDS.has(command) ||
      (tokens.length === 1 && !endsWithSpace)
    ) {
      setDirEntries([]);
      return;
    }

    const lastToken = endsWithSpace ? "" : tokens[tokens.length - 1];
    const slash = lastToken.lastIndexOf("/");
    const dirPart = slash === -1 ? "" : lastToken.slice(0, slash + 1);

    let dir = dirPart;
    if (dir && !dir.startsWith("/")) {
      dir = sessionCwd
        ? `${sessionCwd.replace(/\/+$/, "")}/${dir}`
        : dir;
    }
    if (!dir) dir = sessionCwd || "";

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const data = await listFiles(dir || undefined);
        if (cancelled) return;
        setDirEntries(
          data.entries.map((entry) => ({
            name: entry.name,
            isDir: entry.is_dir,
          }))
        );
      } catch {
        if (!cancelled) setDirEntries([]);
      }
    }, ENV.autocompleteDelay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [input, sessionCwd]);

  const suggestions = useMemo<Suggestion[]>(() => {
    const raw = input;
    const trimmed = raw.replace(/^\s+/, "");
    if (!trimmed || activeService) return [];

    const endsWithSpace = /\s$/.test(raw);
    const tokens = trimmed.split(/\s+/);
    const command = tokens[0];
    const commandPhase = tokens.length === 1 && !endsWithSpace;

    if (commandPhase) {
      const needle = command.toLowerCase();
      const commandMatches = COMMAND_CATALOG.filter((item) =>
        item.name.startsWith(needle)
      )
        .sort((a, b) => a.name.length - b.name.length)
        .map<Suggestion>((item) => ({
          id: `cmd-${item.name}`,
          value: item.name,
          label: item.name,
          hint: item.description,
          icon: item.icon,
        }));

      const savedMatches = savedCommands
        .filter((item) => item.name.toLowerCase().startsWith(needle))
        .map<Suggestion>((item) => ({
          id: `saved-${item.id}`,
          value: item.name,
          label: item.name,
          hint: TEXT.terminal.savedCommandHint,
          icon: "★",
          savedCommandId: item.id,
        }));

      const historyMatches = history
        .filter(
          (line) =>
            line.toLowerCase().startsWith(needle) &&
            line.toLowerCase() !== needle
        )
        .slice(-ENV.historySuggestions)
        .reverse()
        .map<Suggestion>((line) => ({
          id: `hist-${line}`,
          value: line,
          label: line,
          hint: "historial",
          icon: "🕘",
        }));

      return [...savedMatches, ...commandMatches, ...historyMatches].slice(
        0,
        ENV.maxSuggestions
      );
    }

    if (!PATH_COMMANDS.has(command)) return [];

    const lastToken = endsWithSpace ? "" : tokens[tokens.length - 1];
    const slash = lastToken.lastIndexOf("/");
    const prefix = slash === -1 ? lastToken : lastToken.slice(slash + 1);
    const dirPart = slash === -1 ? "" : lastToken.slice(0, slash + 1);
    const lowerPrefix = prefix.toLowerCase();

    return dirEntries
      .filter((entry) => entry.name.toLowerCase().startsWith(lowerPrefix))
      .slice(0, ENV.maxSuggestions)
      .map<Suggestion>((entry) => {
        const completed = `${dirPart}${entry.name}${entry.isDir ? "/" : ""}`;
        const value = endsWithSpace
          ? `${raw}${completed}`
          : `${raw.slice(0, raw.length - lastToken.length)}${completed}`;
        return {
          id: `path-${entry.name}`,
          value,
          label: `${entry.name}${entry.isDir ? "/" : ""}`,
          hint: entry.isDir ? "carpeta" : "archivo",
          icon: entry.isDir ? "📁" : "📄",
        };
      });
  }, [input, history, dirEntries, activeService, savedCommands]);

  const suggestionsVisible =
    showSuggestions && suggestions.length > 0 && !activeService;

  const acceptSuggestion = (suggestion: Suggestion) => {
    if (suggestion.savedCommandId) {
      const item = savedCommands.find(
        (saved) => saved.id === suggestion.savedCommandId
      );
      if (item) {
        onUseSaved(item);
        return;
      }
    }
    setInput(suggestion.value);
    setShowSuggestions(false);
    setSuggestIndex(0);
    resetHistoryIndex();
    focusInput();
  };

  return {
    suggestions,
    suggestionsVisible,
    showSuggestions,
    setShowSuggestions,
    suggestIndex,
    setSuggestIndex,
    acceptSuggestion,
  };
}
