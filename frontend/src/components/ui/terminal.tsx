/* eslint-disable react-hooks/purity */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getServiceLogs,
  listServices,
  LogLine,
  makeServiceName,
  ServiceRecord,
  startService,
  stopService,
} from "@/utils/terminal";
import { API_BASE_URL, listFiles } from "@/utils/api";
import {
  COMMAND_CATALOG,
  PATH_COMMANDS,
  QUICK_COMMAND_GROUPS,
} from "@/utils/commands";
import {
  createSavedCommand,
  getSavedCommandVariables,
  readSavedCommands,
  resolveSavedCommand,
  SavedCommand,
  writeSavedCommands,
} from "@/utils/saved-commands";
import { TEXT } from "@/config/texts";
import { ENV } from "@/config/env";
import Button from "@/components/ui/button";
import Dialog from "@/components/ui/dialog";
import Dot from "@/components/ui/dot";
import EmptyState from "@/components/ui/empty-state";
import FormField from "@/components/ui/form-field";
import IconButton from "@/components/ui/icon-button";
import Input from "@/components/ui/input";
import ListItem from "@/components/ui/list-item";
import MenuPanel from "@/components/ui/menu-panel";
import SectionLabel from "@/components/ui/section-label";
import Textarea from "@/components/ui/textarea";

interface TerminalProps {
  cwd?: string;
}

const PROMPT = TEXT.terminal.prompt;
const HISTORY_KEY = `${ENV.storagePrefix}:terminal-history`;

interface CommandEntry {
  id: string;
  command: string;
  serviceName: string;
  startedAt: number;
  finishedAt: number | null;
  status: "running" | "exited" | "failed";
  exitCode: number | null;
  errorMessage: string | null;
  logs: LogLine[];
}

interface Suggestion {
  id: string;
  value: string;
  label: string;
  hint: string;
  icon: string;
  savedCommandId?: string;
}

interface DirEntry {
  name: string;
  isDir: boolean;
}

function readHistory(): string[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function writeHistory(items: string[]) {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
  } catch {
    return;
  }
}

function formatDuration(startedAt: number, finishedAt: number | null) {
  const end = finishedAt ?? Date.now();
  const ms = Math.max(0, end - startedAt);
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString(ENV.locale, { hour12: false });
}

function normalizePath(path: string) {
  const absolute = path.startsWith("/");
  const stack: string[] = [];

  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      stack.pop();
      continue;
    }
    stack.push(part);
  }

  return `${absolute ? "/" : ""}${stack.join("/")}`;
}

function resolveDir(current: string | undefined, target: string) {
  if (target.startsWith("/")) return normalizePath(target);
  return normalizePath(current ? `${current}/${target}` : target);
}

function savedCommandText(item: SavedCommand) {
  return [item.command, item.arguments].filter(Boolean).join(" ");
}

export default function Terminal({ cwd }: TerminalProps) {
  const [commands, setCommands] = useState<CommandEntry[]>([]);
  const [input, setInput] = useState("");
  const [activeService, setActiveService] = useState<ServiceRecord | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [atBottom, setAtBottom] = useState(true);
  const [, setClock] = useState(0);
  const [quickOpen, setQuickOpen] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestIndex, setSuggestIndex] = useState(0);
  const [dirEntries, setDirEntries] = useState<DirEntry[]>([]);
  const [sessionCwd, setSessionCwd] = useState<string | undefined>(cwd);
  const [savedCommands, setSavedCommands] = useState<SavedCommand[]>([]);
  const [panelTab, setPanelTab] = useState<"quick" | "saved">("quick");
  const [savedSearch, setSavedSearch] = useState("");
  const [saving, setSaving] = useState<{
    id?: string;
    name: string;
    command: string;
    arguments: string;
    description: string;
  } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [parameterizing, setParameterizing] = useState<{
    item: SavedCommand;
    action: "run" | "input";
    values: Record<string, string>;
    variables: string[];
  } | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const currentSeqRef = useRef(-1);
  const historyIndexRef = useRef(-1);
  const streamTokenRef = useRef(0);
  const displayCwd = sessionCwd
    ? sessionCwd.startsWith("/")
      ? sessionCwd
      : `/${sessionCwd}`
    : "/";

  useEffect(() => {
    setSessionCwd(cwd);
  }, [cwd]);

  useEffect(() => {
    setHistory(readHistory());
    setSavedCommands(readSavedCommands());
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!activeService) return;
    const timer = window.setInterval(() => setClock((value) => value + 1), 500);
    return () => window.clearInterval(timer);
  }, [activeService]);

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

    if (!PATH_COMMANDS.has(command) || (tokens.length === 1 && !endsWithSpace)) {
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
        handleUseSaved(item);
        return;
      }
    }
    setInput(suggestion.value);
    setShowSuggestions(false);
    setSuggestIndex(0);
    historyIndexRef.current = -1;
    inputRef.current?.focus();
  };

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

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    setAtBottom(true);
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAtBottom(distance < 40);
  };

  useEffect(() => {
    if (!atBottom) return;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [commands, atBottom]);

  const closeStream = useCallback(() => {
    streamTokenRef.current += 1;
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => closeStream();
  }, [closeStream]);

  const mergeLogs = (serviceName: string, lines: LogLine[]) => {
    setCommands((prev) =>
      prev.map((entry) => {
        if (entry.serviceName !== serviceName) return entry;
        const bySeq = new Map(entry.logs.map((line) => [line.seq, line]));
        for (const line of lines) bySeq.set(line.seq, line);
        const merged = [...bySeq.values()].sort((a, b) => a.seq - b.seq);
        const last = merged[merged.length - 1];
        if (last) {
          currentSeqRef.current = Math.max(currentSeqRef.current, last.seq);
        }
        return { ...entry, logs: merged };
      })
    );
  };

  const finalizeService = async (serviceName: string) => {
    let status: ServiceRecord["status"] | null = null;
    try {
      const services = await listServices();
      status = services.find((item) => item.name === serviceName)?.status ?? null;
    } catch {
      status = null;
    }

    try {
      const lines = await getServiceLogs(
        serviceName,
        ENV.terminalFinalLogLines
      );
      mergeLogs(serviceName, lines);
    } catch {}

    setCommands((prev) =>
      prev.map((entry) => {
        if (entry.serviceName !== serviceName) return entry;
        if (entry.status !== "running") return entry;
        const finishedAt = Date.now();
        if (status?.state === "failed") {
          return {
            ...entry,
            status: "failed",
            exitCode: null,
            errorMessage: status.error,
            finishedAt,
          };
        }
        return {
          ...entry,
          status: "exited",
          exitCode: status?.state === "exited" ? status.code : null,
          finishedAt,
        };
      })
    );
    setActiveService((current) =>
      current?.name === serviceName ? null : current
    );
  };

  const handleStreamEnd = async (
    serviceName: string,
    token: number,
    attempt: number
  ) => {
    if (token !== streamTokenRef.current) return;

    let status: ServiceRecord["status"] | null = null;
    try {
      const services = await listServices();
      status = services.find((item) => item.name === serviceName)?.status ?? null;
    } catch {
      status = null;
    }

    if (token !== streamTokenRef.current) return;

    if (
      status?.state === "running" &&
      attempt < ENV.terminalMaxReconnects
    ) {
      window.setTimeout(() => {
        if (token !== streamTokenRef.current) return;
        connectStream(serviceName, token, attempt + 1);
      }, ENV.terminalReconnectDelay * Math.pow(2, attempt));
      return;
    }

    await finalizeService(serviceName);
  };

  const connectStream = (
    serviceName: string,
    token: number,
    attempt: number
  ) => {
    const url = `${API_BASE_URL}/api/services/${encodeURIComponent(
      serviceName
    )}/logs/stream`;

    const es = new EventSource(url);
    eventSourceRef.current = es;

    es.addEventListener("log", (event) => {
      if (token !== streamTokenRef.current) return;
      try {
        const data = JSON.parse((event as MessageEvent).data) as LogLine;
        if (data.seq <= currentSeqRef.current) return;
        currentSeqRef.current = data.seq;
        setCommands((prev) =>
          prev.map((entry) =>
            entry.serviceName === serviceName
              ? { ...entry, logs: [...entry.logs, data] }
              : entry
          )
        );
      } catch {
        return;
      }
    });

    es.onerror = () => {
      es.close();
      if (eventSourceRef.current === es) eventSourceRef.current = null;
      if (token !== streamTokenRef.current) return;
      void handleStreamEnd(serviceName, token, attempt);
    };
  };

  const pushHistory = (command: string) => {
    const next =
      history[history.length - 1] === command
        ? history
        : [...history, command].slice(-ENV.terminalHistoryLimit);
    setHistory(next);
    writeHistory(next);
  };

  const runCommand = async (command: string) => {
    setError(null);
    closeStream();
    currentSeqRef.current = -1;
    historyIndexRef.current = -1;

    const entryId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const cdMatch = command.match(/^cd(?:\s+(.*))?$/);
    if (cdMatch) {
      const rawTarget = (cdMatch[1] || "").trim().replace(/^["']|["']$/g, "");
      let target: string;

      if (!rawTarget || rawTarget === "~") {
        target = "";
      } else if (rawTarget.startsWith("~/")) {
        target = rawTarget.slice(2);
      } else {
        target = resolveDir(sessionCwd, rawTarget);
      }

      const cdEntry: CommandEntry = {
        id: entryId,
        command,
        serviceName: "",
        startedAt: Date.now(),
        finishedAt: null,
        status: "running",
        exitCode: null,
        errorMessage: null,
        logs: [],
      };

      setCommands((prev) => [...prev, cdEntry]);
      setInput("");
      setQuickOpen(false);
      setShowSuggestions(false);
      pushHistory(command);

      try {
        const data = await listFiles(target || undefined);
        setSessionCwd(data.path);
        setCommands((prev) =>
          prev.map((item) =>
            item.id === entryId
              ? {
                  ...item,
                  status: "exited",
                  exitCode: 0,
                  finishedAt: Date.now(),
                  logs: [
                    {
                      seq: 0,
                      stream: "stdout" as const,
                      line: data.path,
                    },
                  ],
                }
              : item
          )
        );
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : TEXT.terminal.cdError;
        setCommands((prev) =>
          prev.map((item) =>
            item.id === entryId
              ? {
                  ...item,
                  status: "failed",
                  errorMessage: message,
                  finishedAt: Date.now(),
                }
              : item
          )
        );
        setError(message);
      }
      return;
    }

    const serviceName = makeServiceName(command);
    const entry: CommandEntry = {
      id: entryId,
      command,
      serviceName,
      startedAt: Date.now(),
      finishedAt: null,
      status: "running",
      exitCode: null,
      errorMessage: null,
      logs: [],
    };

    setCommands((prev) => [...prev, entry]);
    setInput("");
    setQuickOpen(false);
    setShowSuggestions(false);
    pushHistory(command);

    try {
      const service = await startService({
        name: serviceName,
        command,
        cwd: sessionCwd,
      });
      setActiveService(service);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : TEXT.terminal.startError;
      setCommands((prev) =>
        prev.map((item) =>
          item.id === entryId
            ? {
                ...item,
                status: "failed",
                errorMessage: message,
                finishedAt: Date.now(),
              }
            : item
        )
      );
      setError(message);
      return;
    }

    const token = ++streamTokenRef.current;
    connectStream(serviceName, token, 0);
  };

  const handleStop = async () => {
    if (!activeService) return;
    const serviceName = activeService.name;
    closeStream();
    setActiveService(null);
    setCommands((prev) =>
      prev.map((entry) =>
        entry.serviceName === serviceName && entry.status === "running"
          ? {
              ...entry,
              status: "exited",
              exitCode: null,
              finishedAt: Date.now(),
            }
          : entry
      )
    );

    try {
      await stopService(serviceName);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : TEXT.terminal.stopError
      );
    }
  };

  const handleClear = () => {
    if (!activeService) closeStream();
    setCommands([]);
    setError(null);
    setAtBottom(true);
    inputRef.current?.focus();
  };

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

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
    setPanelTab("saved");
    setQuickOpen(true);
  };

  const handleDeleteSaved = (id: string) => {
    persistSaved(savedCommands.filter((item) => item.id !== id));
    setDeleteId(null);
  };

  const handleRunSaved = async (item: SavedCommand) => {
    if (activeService) {
      setError(TEXT.terminal.runningWarning);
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
      setQuickOpen(false);
      setDeleteId(null);
      void runCommand(command);
      return;
    }

    const value = command.includes("\n")
      ? command.replace(/\n+/g, " ; ")
      : command;
    setInput(value);
    setParameterizing(null);
    setQuickOpen(false);
    setShowSuggestions(false);
    historyIndexRef.current = -1;
    inputRef.current?.focus();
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

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (suggestionsVisible) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSuggestIndex((index) => (index + 1) % suggestions.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSuggestIndex(
          (index) => (index - 1 + suggestions.length) % suggestions.length
        );
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        acceptSuggestion(suggestions[suggestIndex] ?? suggestions[0]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setShowSuggestions(false);
        return;
      }
    }

    if (e.key === "Escape" && quickOpen) {
      e.preventDefault();
      setQuickOpen(false);
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === "s") {
      e.preventDefault();
      openSaveDialog(input);
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      const command = input.trim();
      if (!command) return;
      if (activeService) {
        setError(
          "Hay un comando en ejecución. Espera a que termine o pulsa Ctrl+C."
        );
        return;
      }
      await runCommand(command);
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (history.length === 0) return;
      const nextIndex =
        historyIndexRef.current === -1
          ? history.length - 1
          : Math.max(0, historyIndexRef.current - 1);
      historyIndexRef.current = nextIndex;
      setInput(history[nextIndex]);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIndexRef.current === -1) return;
      const nextIndex = historyIndexRef.current + 1;
      if (nextIndex >= history.length) {
        historyIndexRef.current = -1;
        setInput("");
      } else {
        historyIndexRef.current = nextIndex;
        setInput(history[nextIndex]);
      }
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      handleClear();
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === "c") {
      if (activeService) {
        e.preventDefault();
        await handleStop();
      }
    }
  };

  return (
    <div
      className="relative flex flex-col h-full min-h-0 border border-terminal-border rounded-lg bg-terminal-bg shadow-lg overflow-hidden"
      onClick={(e) => {
        if (!window.getSelection()?.toString()) {
          const target = e.target as HTMLElement;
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
      <div className="px-3 py-2 bg-terminal-panel border-b border-terminal-border flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-mono text-terminal-muted truncate">
            terminal — {displayCwd}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span
            className={`flex items-center gap-1.5 text-[11px] font-mono ${
              activeService ? "text-terminal-green" : "text-terminal-muted"
            }`}
          >
            <Dot
              tone={activeService ? "success" : "muted"}
              pulse={!!activeService}
            />
            {activeService ? TEXT.terminal.runningStatus : TEXT.terminal.readyStatus}
          </span>
          {error && (
            <span className="text-[11px] text-terminal-red truncate max-w-55">
              {error}
            </span>
          )}
          <Button
            onClick={() => setQuickOpen((value) => !value)}
            disabled={!!activeService}
            variant={quickOpen ? "terminalAccent" : "terminalGhost"}
            size="xs"
            className="text-xs"
          >
            ⚡ comandos
          </Button>
          <Button
            onClick={handleClear}
            disabled={commands.length === 0}
            variant="terminalGhost"
            size="xs"
            className="text-xs"
          >
            limpiar
          </Button>
          {activeService && (
            <Button
              onClick={handleStop}
              variant="terminalDanger"
              size="xs"
              className="text-xs font-medium"
            >
              detener
            </Button>
          )}
        </div>
      </div>

      {quickOpen && (
        <>
          <div
            className="absolute inset-0 z-20"
            onClick={() => setQuickOpen(false)}
          />
          <MenuPanel
            tone="terminal"
            className="absolute inset-x-2 top-11 z-30 max-h-[72%] overflow-y-auto"
          >
            <div className="sticky top-0 z-10 bg-terminal-panel border-b border-terminal-border">
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="flex items-center gap-1">
                  <ListItem
                    tone="terminal"
                    size="none"
                    fullWidth={false}
                    active={panelTab === "quick"}
                    className="rounded-md px-2 py-1 text-[11px]"
                    onClick={() => setPanelTab("quick")}
                  >
                    ⚡ Rápidos
                  </ListItem>
                  <ListItem
                    tone="terminal"
                    size="none"
                    fullWidth={false}
                    active={panelTab === "saved"}
                    className="rounded-md px-2 py-1 text-[11px]"
                    onClick={() => {
                      setPanelTab("saved");
                      setDeleteId(null);
                    }}
                  >
                    ★ Guardados ({savedCommands.length})
                  </ListItem>
                </div>
                <Button
                  variant="terminalGhost"
                  size="none"
                  className="text-[11px]"
                  onClick={() => setQuickOpen(false)}
                >
                  {TEXT.terminal.close}
                </Button>
              </div>
              {panelTab === "saved" && (
                <div className="flex items-center gap-2 px-3 pb-2">
                  <Input
                    variant="terminalInline"
                    value={savedSearch}
                    onChange={(e) => setSavedSearch(e.target.value)}
                    placeholder={TEXT.files.searchSaved}
                  />
                  <Button
                    onClick={() => openSaveDialog(input)}
                    variant="terminalPrimary"
                    size="xs"
                    className="shrink-0"
                  >
                    ＋ Guardar
                  </Button>
                </div>
              )}
            </div>

            {panelTab === "quick" ? (
              QUICK_COMMAND_GROUPS.map((group) => (
                <div key={group.title} className="px-2 py-2">
                  <SectionLabel tone="terminal" className="px-1 pb-1">
                    {group.title}
                  </SectionLabel>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {group.commands.map((item) => (
                      <ListItem
                        key={item.command}
                        tone="terminal"
                        size="xs"
                        leading={
                          <span className="text-sm leading-none">{item.icon}</span>
                        }
                        onClick={() => {
                          setInput(item.command);
                          setQuickOpen(false);
                          setShowSuggestions(false);
                          inputRef.current?.focus();
                        }}
                      >
                        <span className="block text-xs text-terminal-text truncate">
                          {item.label}
                        </span>
                        <span className="block text-[10px] font-mono text-terminal-muted truncate">
                          {item.command}
                        </span>
                      </ListItem>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="px-2 py-2">
                {savedCommands.length === 0 ? (
                  <EmptyState tone="terminal" size="sm">
                    {TEXT.terminal.noSavedCommands}
                    <div className="mt-3">
                      <Button
                        variant="terminalPrimary"
                        size="xs-wide"
                        pill
                        onClick={() => openSaveDialog(input)}
                      >
                        {TEXT.terminal.saveCurrent}
                      </Button>
                    </div>
                  </EmptyState>
                ) : filteredSaved.length === 0 ? (
                  <EmptyState tone="terminal" size="sm">
                    {TEXT.terminal.noSavedResults(savedSearch)}
                  </EmptyState>
                ) : (
                  <div className="space-y-1">
                    {filteredSaved.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-terminal-border bg-terminal-panel/60 px-2.5 py-2"
                      >
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs text-terminal-text truncate">
                              {item.name}
                            </p>
                            <p className="text-[10px] font-mono text-terminal-muted truncate">
                              {savedCommandText(item)}
                            </p>
                            {item.description && (
                              <p className="mt-0.5 text-[10px] text-terminal-muted truncate">
                                {item.description}
                              </p>
                            )}
                          </div>
                          {deleteId === item.id ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <IconButton
                                size="xs"
                                tone="danger"
                                label={TEXT.terminal.yes}
                                onClick={() => handleDeleteSaved(item.id)}
                              >
                                {TEXT.terminal.yes}
                              </IconButton>
                              <IconButton
                                size="xs"
                                label={TEXT.terminal.no}
                                onClick={() => setDeleteId(null)}
                              >
                                {TEXT.terminal.no}
                              </IconButton>
                            </div>
                          ) : (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <IconButton
                                tone="success"
                                label={TEXT.terminal.run}
                                onClick={() => handleRunSaved(item)}
                                disabled={!!activeService}
                              >
                                ▶
                              </IconButton>
                              <IconButton
                                label={TEXT.terminal.useInInput}
                                onClick={() => handleUseSaved(item)}
                              >
                                ↳
                              </IconButton>
                              <IconButton
                                label={TEXT.common.edit}
                                onClick={() => openSaveDialog(item.command, item)}
                              >
                                ✏️
                              </IconButton>
                              <IconButton
                                label={TEXT.common.delete}
                                onClick={() => setDeleteId(item.id)}
                              >
                                🗑️
                              </IconButton>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </MenuPanel>
        </>
      )}

      <div className="relative flex-1 min-h-0">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="h-full overflow-y-auto p-4 font-mono text-sm text-terminal-text space-y-3"
        >
          {commands.length === 0 && (
            <div className="text-terminal-muted text-xs space-y-1">
              <p>Escribe un comando y pulsa Enter.</p>
              <p>↑ / ↓ historial · Ctrl+L limpiar · Ctrl+C detener</p>
            </div>
          )}

          {commands.map((cmd) => (
            <div key={cmd.id} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="text-terminal-muted">{formatTime(cmd.startedAt)}</span>
                <span className="text-terminal-green">{PROMPT}</span>
                <span className="text-terminal-yellow break-all">{cmd.command}</span>
                {cmd.status === "running" && (
                  <span className="text-terminal-blue animate-pulse">
                    ejecutando… · {formatDuration(cmd.startedAt, null)}
                  </span>
                )}
                {cmd.status === "exited" && (
                  <span
                    className={
                      cmd.exitCode === 0
                        ? "text-terminal-muted"
                        : "text-terminal-orange"
                    }
                  >
                    finalizado
                    {cmd.exitCode != null ? ` · código ${cmd.exitCode}` : ""} ·{" "}
                    {formatDuration(cmd.startedAt, cmd.finishedAt)}
                  </span>
                )}
                {cmd.status === "failed" && (
                  <span className="text-terminal-red">
                    error · {formatDuration(cmd.startedAt, cmd.finishedAt)}
                  </span>
                )}
              </div>

              {cmd.logs.length > 0 && (
                <div className="ml-5 border-l border-terminal-border pl-3">
                  {cmd.logs.map((line) => (
                    <div
                      key={line.seq}
                      className={`text-[12px] leading-relaxed whitespace-pre-wrap wrap-break-word ${
                        line.stream === "stderr"
                          ? "text-terminal-red"
                          : "text-terminal-text"
                      }`}
                    >
                      {line.line || "\u00a0"}
                    </div>
                  ))}
                </div>
              )}

              {cmd.status === "failed" && cmd.logs.length === 0 && (
                <div className="ml-5 text-[12px] text-terminal-red">
                  {cmd.errorMessage || TEXT.terminal.noCommandStarted}
                </div>
              )}

              {cmd.status === "running" && cmd.logs.length === 0 && (
                <div className="ml-5 text-[12px] text-terminal-muted">
                  esperando salida…
                </div>
              )}
            </div>
          ))}
        </div>

        {!atBottom && (
          <Button
            variant="terminalRaised"
            size="xs-wide"
            pill
            className="absolute bottom-3 right-4 shadow-lg"
            onClick={scrollToBottom}
          >
            {TEXT.terminal.toBottom}
          </Button>
        )}
      </div>

      <div className="relative p-3 border-t border-terminal-border bg-terminal-panel flex items-center gap-2">
        {suggestionsVisible && (
          <MenuPanel
            tone="terminal"
            className="absolute bottom-full left-2 right-2 mb-1 z-40 overflow-hidden"
          >
            <div className="max-h-56 overflow-y-auto py-1">
              {suggestions.map((suggestion, index) => (
                <ListItem
                  key={suggestion.id}
                  tone="terminal"
                  size="none"
                  active={index === suggestIndex}
                  className="gap-2 px-3 py-1.5"
                  leading={
                    <span className="text-sm leading-none">{suggestion.icon}</span>
                  }
                  trailing={
                    <span className="text-[10px] text-terminal-muted truncate max-w-[45%]">
                      {suggestion.hint}
                    </span>
                  }
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => acceptSuggestion(suggestion)}
                  onMouseEnter={() => setSuggestIndex(index)}
                >
                  <span className="text-xs font-mono text-terminal-text truncate">
                    {suggestion.label}
                  </span>
                </ListItem>
              ))}
            </div>
            <div className="px-3 py-1 border-t border-terminal-border text-[10px] text-terminal-muted">
              Tab completar · ↑↓ navegar · Esc cerrar
            </div>
          </MenuPanel>
        )}

        <span className="text-terminal-green text-sm font-mono select-none shrink-0">
          {PROMPT}
        </span>
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            historyIndexRef.current = -1;
            setShowSuggestions(true);
            setSuggestIndex(0);
          }}
          onBlur={() => {
            window.setTimeout(() => setShowSuggestions(false), 120);
          }}
          onKeyDown={handleKeyDown}
          disabled={!!activeService}
          placeholder={
            activeService
              ? TEXT.terminal.commandRunningPlaceholder
              : TEXT.terminal.commandPlaceholder
          }
          className="flex-1 min-w-0 bg-transparent text-terminal-text outline-none placeholder-terminal-muted text-sm disabled:opacity-60"
          aria-label={TEXT.terminal.commandLabel}
          autoComplete="off"
          spellCheck={false}
        />
      </div>

      <Dialog
        open={!!saving}
        tone="terminal"
        title={saving?.id ? TEXT.terminal.editTitle : TEXT.terminal.saveTitle}
        titleId="saved-command-title"
        onClose={closeSaveDialog}
        closeOnEscape
        onSubmit={handleSaveSubmit}
        error={saveError}
        actions={
          <>
            <Button
              variant="terminalGhost"
              size="xs"
              onClick={closeSaveDialog}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="terminalPrimary" size="xs">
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
                onChange={(event) =>
                  setSaving({ ...saving, name: event.target.value })
                }
                placeholder={TEXT.terminal.namePlaceholder}
              />
            </FormField>
            <FormField label={TEXT.terminal.commandScriptLabel} tone="terminal">
              <Textarea
                variant="terminal"
                className="mt-1"
                value={saving.command}
                onChange={(event) =>
                  setSaving({ ...saving, command: event.target.value })
                }
                rows={3}
                placeholder={TEXT.terminal.pythonPlaceholder}
              />
            </FormField>
            <FormField label={TEXT.terminal.argumentsLabel} tone="terminal">
              <Input
                variant="terminal"
                className="mt-1 font-mono"
                value={saving.arguments}
                onChange={(event) =>
                  setSaving({ ...saving, arguments: event.target.value })
                }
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
                  setSaving({ ...saving, description: event.target.value })
                }
                placeholder={TEXT.terminal.optionalPlaceholder}
              />
            </FormField>
          </div>
        )}
      </Dialog>

      <Dialog
        open={!!parameterizing}
        tone="terminal"
        title={
          parameterizing?.action === "run"
            ? TEXT.terminal.run
            : TEXT.terminal.useCommand
        }
        titleId="saved-command-parameters-title"
        titleClassName="mb-1"
        overlayClassName="z-60"
        onClose={() => setParameterizing(null)}
        closeOnEscape
        onSubmit={handleParameterSubmit}
        actions={
          <>
            <Button
              variant="terminalGhost"
              size="xs"
              onClick={() => setParameterizing(null)}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="terminalPrimary" size="xs">
              {parameterizing?.action === "run"
                ? TEXT.terminal.run
                : TEXT.terminal.useCommand}
            </Button>
          </>
        }
      >
        {parameterizing && (
          <>
            <p className="mb-3 text-[11px] text-terminal-muted">
              {parameterizing.item.name}
            </p>
            <div className="space-y-3">
              {parameterizing.variables.map((name, index) => (
                <FormField key={name} label={name} tone="terminal">
                  <Input
                    variant="terminal"
                    className="mt-1"
                    autoFocus={index === 0}
                    required
                    value={parameterizing.values[name]}
                    onChange={(event) =>
                      setParameterizing((current) =>
                        current
                          ? {
                              ...current,
                              values: {
                                ...current.values,
                                [name]: event.target.value,
                              },
                            }
                          : current
                      )
                    }
                    placeholder={`Valor para ${name}`}
                  />
                </FormField>
              ))}
            </div>
          </>
        )}
      </Dialog>
    </div>
  );
}
