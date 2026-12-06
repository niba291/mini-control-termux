/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listFiles } from "@/utils/api";
import { TEXT } from "@/config/texts";
import {
  LogLine,
  makeServiceName,
  ServiceRecord,
  startService,
  stopService,
} from "@/utils/terminal";
import {
  createTerminalLogStream,
  TerminalLogStream,
} from "@/utils/terminal-stream";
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

  const streamRef = useRef<TerminalLogStream | null>(null);

  const displayCwd = sessionCwd
    ? sessionCwd.startsWith("/")
      ? sessionCwd
      : `/${sessionCwd}`
    : "/";

  useEffect(() => {
    setSessionCwd(cwd);
  }, [cwd]);

  const closeStream = useCallback(() => {
    streamRef.current?.close();
    streamRef.current = null;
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
        return { ...entry, logs: merged };
      })
    );
  };

  const finalizeService = (
    serviceName: string,
    status: ServiceRecord["status"] | null,
    lines: LogLine[]
  ) => {
    mergeLogs(serviceName, lines);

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

  const startStream = (serviceName: string) => {
    const stream = createTerminalLogStream({
      serviceName,
      onLog: (line) => {
        setCommands((prev) =>
          prev.map((entry) =>
            entry.serviceName === serviceName
              ? { ...entry, logs: [...entry.logs, line] }
              : entry
          )
        );
      },
      onEnd: ({ status, logs }) => finalizeService(serviceName, status, logs),
    });
    streamRef.current = stream;
    stream.start();
  };

  const runCommand = async (command: string) => {
    setError(null);
    closeStream();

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

    startStream(serviceName);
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
