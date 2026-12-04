/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listFiles } from "@/utils/api";
import { ENV } from "@/config/env";
import { TEXT } from "@/config/texts";
import {
  getServiceLogs,
  listServices,
  LogLine,
  makeServiceName,
  ServiceRecord,
  startService,
  stopService,
} from "@/utils/terminal";
import { resolveDir } from "@/utils/terminal-path";
import { CommandEntry } from "@/utils/terminal-types";

interface UseTerminalSessionOptions {
  cwd?: string;
  onCommandStart: (command: string) => void;
  onCleared: () => void;
}

export function useTerminalSession({
  cwd,
  onCommandStart,
  onCleared,
}: UseTerminalSessionOptions) {
  const [commands, setCommands] = useState<CommandEntry[]>([]);
  const [activeService, setActiveService] = useState<ServiceRecord | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [sessionCwd, setSessionCwd] = useState<string | undefined>(cwd);

  const eventSourceRef = useRef<EventSource | null>(null);
  const currentSeqRef = useRef(-1);
  const streamTokenRef = useRef(0);

  const displayCwd = sessionCwd
    ? sessionCwd.startsWith("/")
      ? sessionCwd
      : `/${sessionCwd}`
    : "/";

  useEffect(() => {
    setSessionCwd(cwd);
  }, [cwd]);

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

    if (status?.state === "running" && attempt < ENV.terminalMaxReconnects) {
      window.setTimeout(() => {
        if (token !== streamTokenRef.current) return;
        connectStream(serviceName, token, attempt + 1);
      }, ENV.terminalReconnectDelay * Math.pow(2, attempt));
      return;
    }

    await finalizeService(serviceName);
  };

  function connectStream(
    serviceName: string,
    token: number,
    attempt: number
  ) {
    const url = `/api/services/${encodeURIComponent(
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
  }

  const runCommand = async (command: string) => {
    setError(null);
    closeStream();
    currentSeqRef.current = -1;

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
      onCommandStart(command);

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
          err instanceof Error ? err.message : TEXT.terminal.cdError;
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
    onCommandStart(command);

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

  const stop = async () => {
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
      setError(err instanceof Error ? err.message : TEXT.terminal.stopError);
    }
  };

  const clear = () => {
    if (!activeService) closeStream();
    setCommands([]);
    setError(null);
    onCleared();
  };

  return {
    commands,
    activeService,
    error,
    displayCwd,
    sessionCwd,
    runCommand,
    stop,
    clear,
    reportError: setError,
  };
}
