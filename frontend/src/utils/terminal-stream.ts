import { ENV } from "@/config/env";
import {
  getServiceLogs,
  listServices,
  LogLine,
  ServiceRecord,
} from "@/utils/terminal";

export interface TerminalStreamEnd {
  status: ServiceRecord["status"] | null;
  logs: LogLine[];
}

interface TerminalStreamOptions {
  serviceName: string;
  onLog: (line: LogLine) => void;
  onEnd: (result: TerminalStreamEnd) => void;
}

export function createTerminalLogStream({
  serviceName,
  onLog,
  onEnd,
}: TerminalStreamOptions) {
  let eventSource: EventSource | null = null;
  let token = 0;
  let seq = -1;
  let closed = false;

  async function fetchStatus() {
    try {
      const services = await listServices();
      return (
        services.find((item) => item.name === serviceName)?.status ?? null
      );
    } catch {
      return null;
    }
  }

  async function fetchLogs() {
    try {
      return await getServiceLogs(serviceName, ENV.terminalFinalLogLines);
    } catch {
      return [];
    }
  }

  async function handleEnd(attempt: number) {
    const currentToken = token;
    const status = await fetchStatus();
    if (closed || currentToken !== token) return;

    if (status?.state === "running" && attempt < ENV.terminalMaxReconnects) {
      window.setTimeout(() => {
        if (closed || currentToken !== token) return;
        connect(attempt + 1);
      }, ENV.terminalReconnectDelay * Math.pow(2, attempt));
      return;
    }

    const logs = await fetchLogs();
    if (closed || currentToken !== token) return;
    onEnd({ status, logs });
  }

  function connect(attempt: number) {
    if (closed) return;

    const currentToken = token;
    const url = `/api/services/${encodeURIComponent(serviceName)}/logs/stream`;
    const source = new EventSource(url);
    eventSource = source;

    source.addEventListener("log", (event) => {
      if (closed || currentToken !== token) return;
      try {
        const line = JSON.parse((event as MessageEvent).data) as LogLine;
        if (line.seq <= seq) return;
        seq = line.seq;
        onLog(line);
      } catch {
        return;
      }
    });

    source.onerror = () => {
      source.close();
      if (eventSource === source) eventSource = null;
      if (closed || currentToken !== token) return;
      void handleEnd(attempt);
    };
  }

  function close() {
    closed = true;
    token += 1;
    eventSource?.close();
    eventSource = null;
  }

  return {
    start() {
      connect(0);
    },
    close,
  };
}

export type TerminalLogStream = ReturnType<typeof createTerminalLogStream>;
