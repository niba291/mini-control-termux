"use client";

import { useEffect, useRef, useState } from "react";
import {
  LogLine,
  makeServiceName,
  startService,
  stopService,
  ServiceRecord,
} from "@/utils/terminal";
import { API_BASE_URL } from "@/utils/api";

interface TerminalProps {
  cwd?: string;
}

const PROMPT = "user@mini-control:~$ ";

interface CommandEntry {
  id: string;
  command: string;
  timestamp: number;
  serviceName: string;
  status: "running" | "exited" | "failed";
  exitCode: number | null;
  logs: LogLine[];
}

export default function Terminal({ cwd }: TerminalProps) {
  const [commands, setCommands] = useState<CommandEntry[]>([]);
  const [input, setInput] = useState("");
  const [activeService, setActiveService] = useState<ServiceRecord | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const currentSeqRef = useRef<number>(0);

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [commands]);

  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, []);

  const closeStream = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  };

  const runCommand = async (command: string) => {
    setError(null);
    closeStream();
    currentSeqRef.current = 0;

    const serviceName = makeServiceName(command);
    const entryId = Date.now().toString();

    const initialEntry: CommandEntry = {
      id: entryId,
      command,
      timestamp: Date.now(),
      serviceName,
      status: "running",
      exitCode: null,
      logs: [],
    };

    setCommands((prev) => [...prev, initialEntry]);
    setInput("");
    scrollToBottom();

    try {
      const service = await startService({ name: serviceName, command, cwd });
      setActiveService(service);
    } catch (err) {
      setCommands((prev) =>
        prev.map((e) =>
          e.id === entryId
            ? { ...e, status: "failed", logs: [...e.logs] }
            : e
        )
      );
      setError(
        err instanceof Error ? err.message : "Error al iniciar el comando"
      );
      return;
    }

    const apiUrl = new URL(
      `${API_BASE_URL}/api/services/${encodeURIComponent(serviceName)}/logs/stream`
    );

    const es = new EventSource(apiUrl.toString());
    eventSourceRef.current = es;

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as LogLine;
        if (data.seq <= currentSeqRef.current) return;
        currentSeqRef.current = data.seq;

        setCommands((prev) =>
          prev.map((e) => {
            if (e.id !== entryId) return e;
            return { ...e, logs: [...e.logs, data] };
          })
        );
        scrollToBottom();
      } catch {
      }
    };

    es.onerror = () => {
      es.close();
      if (eventSourceRef.current === es) {
        eventSourceRef.current = null;
      }
      setCommands((prev) =>
        prev.map((e) => {
          if (e.id !== entryId) return e;
          return { ...e, status: "exited", exitCode: null };
        })
      );
      setActiveService(null);
    };
  };

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      const command = input.trim();
      if (!command) return;
      if (activeService) {
        setError("Hay un comando en ejecución. Espera a que termine.");
        return;
      }
      await runCommand(command);
    }
  };

  const handleStop = async () => {
    if (!activeService) return;
    try {
      await stopService(activeService.name);
      closeStream();
      setActiveService(null);
      setCommands((prev) =>
        prev.map((e) =>
          e.serviceName === activeService!.name
            ? { ...e, status: "exited", exitCode: null }
            : e
        )
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al detener el comando"
      );
    }
  };

  const handleClear = () => {
    setCommands([]);
    setError(null);
  };

  const formatLogLine = (line: LogLine) => {
    const prefix = line.stream === "stderr" ? "[stderr] " : "";
    return prefix + line.text;
  };

  return (
    <div className="flex flex-col h-full border border-zinc-800 dark:border-zinc-700 rounded-lg bg-zinc-950 dark:bg-zinc-950 shadow-lg overflow-hidden flex-1 min-h-[400px]">
      <div className="px-3 py-2 bg-zinc-900 dark:bg-zinc-900 border-b border-zinc-800 dark:border-zinc-700 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <span className="w-3 h-3 rounded-full bg-red-500"></span>
            <span className="w-3 h-3 rounded-full bg-yellow-500"></span>
            <span className="w-3 h-3 rounded-full bg-green-500"></span>
          </div>
          <span className="text-xs font-mono text-zinc-500">
            terminal — {cwd || "/"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {error && (
            <span className="text-xs text-red-400 animate-pulse">{error}</span>
          )}
          <button
            onClick={handleClear}
            className="text-xs text-zinc-500 hover:text-zinc-300"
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

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 font-mono text-sm text-zinc-300 space-y-2"
      >
        {commands.map((cmd) => (
          <div key={cmd.id} className="flex flex-col gap-1">
            <div className="flex items-center gap-2 text-zinc-500 text-xs mb-1">
              <span className="text-green-400">{PROMPT}</span>
              <span className="text-yellow-400">{cmd.command}</span>
              {cmd.status === "running" && (
                <span className="text-blue-400 animate-pulse"> …ejecutando</span>
              )}
              {cmd.status === "exited" && (
                <span className="text-zinc-500">
                  (finalizado{cmd.exitCode != null ? ` código ${cmd.exitCode}` : ""})
                </span>
              )}
              {cmd.status === "failed" && (
                <span className="text-red-400">(error)</span>
              )}
            </div>
            {cmd.logs.length > 0 && (
              <div className="ml-6 whitespace-pre-wrap text-zinc-200">
                {cmd.logs.map((line) => (
                  <div key={line.seq} className="text-[12px]">
                    {formatLogLine(line)}
                  </div>
                ))}
              </div>
            )}
            {cmd.status === "failed" && cmd.logs.length === 0 && (
              <div className="ml-6 text-[12px] text-red-400">
                No se pudo iniciar el comando.
              </div>
            )}
          </div>
        ))}
        {activeService && commands.length === 0 && (
          <div className="text-center text-zinc-500 text-xs mt-4">
            Ejecutando comando…
          </div>
        )}
      </div>

      <div className="p-3 border-t border-zinc-800 dark:border-zinc-700 bg-zinc-900 flex items-center gap-2">
        <span className="text-green-500 text-sm font-mono select-none w-[8ch]">
          {PROMPT}
        </span>
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={!!activeService}
          placeholder={activeService ? "Comando en ejecución…" : "Escribe un comando…"}
          className="flex-1 bg-transparent text-zinc-200 outline-none placeholder-zinc-600 text-sm"
        />
      </div>
    </div>
  );
}
