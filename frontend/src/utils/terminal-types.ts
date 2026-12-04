import { LogLine } from "@/utils/terminal";

export interface CommandEntry {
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

export interface Suggestion {
  id: string;
  value: string;
  label: string;
  hint: string;
  icon: string;
  savedCommandId?: string;
}

export interface DirEntry {
  name: string;
  isDir: boolean;
}
