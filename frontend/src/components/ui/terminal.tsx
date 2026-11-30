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

interface TerminalProps {
  cwd?: string;
}

const PROMPT = "user@mini-control:~$ ";
const HISTORY_KEY = "mini-control:terminal-history";
const MAX_HISTORY = 100;
const MAX_RECONNECTS = 3;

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
  return new Date(timestamp).toLocaleTimeString("es", { hour12: false });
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
    }, 150);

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

      const historyMatches = history
        .filter(
          (line) =>
            line.toLowerCase().startsWith(needle) &&
            line.toLowerCase() !== needle
        )
        .slice(-4)
        .reverse()
        .map<Suggestion>((line) => ({
          id: `hist-${line}`,
          value: line,
          label: line,
          hint: "historial",
          icon: "🕘",
        }));

      return [...commandMatches, ...historyMatches].slice(0, 8);
    }

    if (!PATH_COMMANDS.has(command)) return [];

    const lastToken = endsWithSpace ? "" : tokens[tokens.length - 1];
    const slash = lastToken.lastIndexOf("/");
    const prefix = slash === -1 ? lastToken : lastToken.slice(slash + 1);
    const dirPart = slash === -1 ? "" : lastToken.slice(0, slash + 1);
    const lowerPrefix = prefix.toLowerCase();

    return dirEntries
      .filter((entry) => entry.name.toLowerCase().startsWith(lowerPrefix))
      .slice(0, 8)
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
  }, [input, history, dirEntries, activeService]);

  const suggestionsVisible =
    showSuggestions && suggestions.length > 0 && !activeService;

  const acceptSuggestion = (suggestion: Suggestion) => {
    setInput(suggestion.value);
    setShowSuggestions(false);
    setSuggestIndex(0);
    historyIndexRef.current = -1;
    inputRef.current?.focus();
  };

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
      const lines = await getServiceLogs(serviceName, 500);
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

    if (status?.state === "running" && attempt < MAX_RECONNECTS) {
      window.setTimeout(() => {
        if (token !== streamTokenRef.current) return;
        connectStream(serviceName, token, attempt + 1);
      }, 300 * Math.pow(2, attempt));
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
        : [...history, command].slice(-MAX_HISTORY);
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
            : "No se pudo cambiar de carpeta";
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
        err instanceof Error ? err.message : "Error al iniciar el comando";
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
        err instanceof Error ? err.message : "Error al detener el comando"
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
      className="relative flex flex-col h-full min-h-0 border border-zinc-800 rounded-lg bg-zinc-950 shadow-lg overflow-hidden"
      onClick={(e) => {
        if (!window.getSelection()?.toString()) {
          const target = e.target as HTMLElement;
          if (target.closest("button")) return;
          inputRef.current?.focus();
        }
      }}
    >
      <div className="px-3 py-2 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex gap-1.5 shrink-0">
            <span className="w-3 h-3 rounded-full bg-red-500" />
            <span className="w-3 h-3 rounded-full bg-yellow-500" />
            <span className="w-3 h-3 rounded-full bg-green-500" />
          </div>
          <span className="text-xs font-mono text-zinc-500 truncate">
            terminal — {displayCwd}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span
            className={`flex items-center gap-1.5 text-[11px] font-mono ${
              activeService ? "text-green-400" : "text-zinc-500"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                activeService ? "bg-green-400 animate-pulse" : "bg-zinc-600"
              }`}
            />
            {activeService ? "en ejecución" : "listo"}
          </span>
          {error && (
            <span className="text-[11px] text-red-400 truncate max-w-[220px]">
              {error}
            </span>
          )}
          <button
            onClick={() => setQuickOpen((value) => !value)}
            disabled={!!activeService}
            className={`text-xs disabled:opacity-40 disabled:cursor-not-allowed ${
              quickOpen
                ? "text-blue-400"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            ⚡ comandos
          </button>
          <button
            onClick={handleClear}
            disabled={commands.length === 0}
            className="text-xs text-zinc-500 hover:text-zinc-300 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            limpiar
          </button>
          {activeService && (
            <button
              onClick={handleStop}
              className="text-xs text-red-400 hover:text-red-300 font-medium"
            >
              detener
            </button>
          )}
        </div>
      </div>

      {quickOpen && (
        <>
          <div
            className="absolute inset-0 z-20"
            onClick={() => setQuickOpen(false)}
          />
          <div className="absolute inset-x-2 top-11 z-30 max-h-[72%] overflow-y-auto rounded-lg border border-zinc-700 bg-zinc-900 shadow-2xl">
            <div className="sticky top-0 flex items-center justify-between px-3 py-2 bg-zinc-900 border-b border-zinc-800">
              <span className="text-xs font-medium text-zinc-200">
                Comandos rápidos
              </span>
              <button
                onClick={() => setQuickOpen(false)}
                className="text-[11px] text-zinc-500 hover:text-zinc-200"
              >
                cerrar
              </button>
            </div>
            {QUICK_COMMAND_GROUPS.map((group) => (
              <div key={group.title} className="px-2 py-2">
                <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                  {group.title}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {group.commands.map((item) => (
                    <button
                      key={item.command}
                      onClick={() => {
                        setInput(item.command);
                        setQuickOpen(false);
                        setShowSuggestions(false);
                        inputRef.current?.focus();
                      }}
                      className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-zinc-800 transition-colors"
                    >
                      <span className="text-sm leading-none shrink-0">
                        {item.icon}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs text-zinc-200 truncate">
                          {item.label}
                        </span>
                        <span className="block text-[10px] font-mono text-zinc-500 truncate">
                          {item.command}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="relative flex-1 min-h-0">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="h-full overflow-y-auto p-4 font-mono text-sm text-zinc-300 space-y-3"
        >
          {commands.length === 0 && (
            <div className="text-zinc-500 text-xs space-y-1">
              <p>Escribe un comando y pulsa Enter.</p>
              <p>↑ / ↓ historial · Ctrl+L limpiar · Ctrl+C detener</p>
            </div>
          )}

          {commands.map((cmd) => (
            <div key={cmd.id} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="text-zinc-600">{formatTime(cmd.startedAt)}</span>
                <span className="text-green-400">{PROMPT}</span>
                <span className="text-yellow-400 break-all">{cmd.command}</span>
                {cmd.status === "running" && (
                  <span className="text-blue-400 animate-pulse">
                    ejecutando… · {formatDuration(cmd.startedAt, null)}
                  </span>
                )}
                {cmd.status === "exited" && (
                  <span
                    className={
                      cmd.exitCode === 0
                        ? "text-zinc-500"
                        : "text-orange-400"
                    }
                  >
                    finalizado
                    {cmd.exitCode != null ? ` · código ${cmd.exitCode}` : ""} ·{" "}
                    {formatDuration(cmd.startedAt, cmd.finishedAt)}
                  </span>
                )}
                {cmd.status === "failed" && (
                  <span className="text-red-400">
                    error · {formatDuration(cmd.startedAt, cmd.finishedAt)}
                  </span>
                )}
              </div>

              {cmd.logs.length > 0 && (
                <div className="ml-5 border-l border-zinc-800 pl-3">
                  {cmd.logs.map((line) => (
                    <div
                      key={line.seq}
                      className={`text-[12px] leading-relaxed whitespace-pre-wrap break-words ${
                        line.stream === "stderr"
                          ? "text-red-400"
                          : "text-zinc-200"
                      }`}
                    >
                      {line.line || "\u00a0"}
                    </div>
                  ))}
                </div>
              )}

              {cmd.status === "failed" && cmd.logs.length === 0 && (
                <div className="ml-5 text-[12px] text-red-400">
                  {cmd.errorMessage || "No se pudo iniciar el comando."}
                </div>
              )}

              {cmd.status === "running" && cmd.logs.length === 0 && (
                <div className="ml-5 text-[12px] text-zinc-500">
                  esperando salida…
                </div>
              )}
            </div>
          ))}
        </div>

        {!atBottom && (
          <button
            onClick={scrollToBottom}
            className="absolute bottom-3 right-4 px-3 py-1.5 rounded-full bg-zinc-800 border border-zinc-700 text-[11px] text-zinc-200 shadow-lg hover:bg-zinc-700"
          >
            ↓ Ir al final
          </button>
        )}
      </div>

      <div className="relative p-3 border-t border-zinc-800 bg-zinc-900 flex items-center gap-2">
        {suggestionsVisible && (
          <div className="absolute bottom-full left-2 right-2 mb-1 z-40 rounded-lg border border-zinc-700 bg-zinc-900 shadow-2xl overflow-hidden">
            <div className="max-h-56 overflow-y-auto py-1">
              {suggestions.map((suggestion, index) => (
                <button
                  key={suggestion.id}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => acceptSuggestion(suggestion)}
                  onMouseEnter={() => setSuggestIndex(index)}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 text-left transition-colors ${
                    index === suggestIndex
                      ? "bg-zinc-800"
                      : "hover:bg-zinc-800/60"
                  }`}
                >
                  <span className="text-sm leading-none shrink-0">
                    {suggestion.icon}
                  </span>
                  <span className="text-xs font-mono text-zinc-200 truncate">
                    {suggestion.label}
                  </span>
                  <span className="ml-auto text-[10px] text-zinc-500 truncate max-w-[45%]">
                    {suggestion.hint}
                  </span>
                </button>
              ))}
            </div>
            <div className="px-3 py-1 border-t border-zinc-800 text-[10px] text-zinc-500">
              Tab completar · ↑↓ navegar · Esc cerrar
            </div>
          </div>
        )}

        <span className="text-green-500 text-sm font-mono select-none shrink-0">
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
              ? "Comando en ejecución…"
              : "Escribe un comando… (Tab autocompleta)"
          }
          className="flex-1 min-w-0 bg-transparent text-zinc-200 outline-none placeholder-zinc-600 text-sm disabled:opacity-60"
          aria-label="Comando"
          autoComplete="off"
          spellCheck={false}
        />
      </div>
    </div>
  );
}
