import { ENV } from "@/config/env";

export interface SavedCommand {
  id: string;
  name: string;
  command: string;
  arguments: string;
  description: string;
  createdAt: number;
  updatedAt: number;
}

const STORAGE_KEY = `${ENV.storagePrefix}:terminal-saved-commands`;
const VARIABLE_PATTERN = /\{([a-zA-Z_][a-zA-Z0-9_-]*)\}/g;

export function getSavedCommandVariables(item: SavedCommand): string[] {
  const command = [item.command, item.arguments].join(" ");
  return [...new Set([...command.matchAll(VARIABLE_PATTERN)].map((match) => match[1]))];
}

export function resolveSavedCommand(
  item: SavedCommand,
  values: Record<string, string>
): string {
  const command = [item.command, item.arguments].filter(Boolean).join(" ");
  return command.replace(VARIABLE_PATTERN, (_marker, name: string) => {
    const value = values[name] ?? "";
    return `'${value.replace(/'/g, "'\\''")}'`;
  });
}

export function readSavedCommands(): SavedCommand[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(
        (value): value is Record<string, unknown> =>
          !!value && typeof value === "object"
      )
      .map((value) => ({
        id:
          typeof value.id === "string"
            ? value.id
            : `saved-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: typeof value.name === "string" ? value.name : "",
        command: typeof value.command === "string" ? value.command : "",
        arguments:
          typeof value.arguments === "string" ? value.arguments : "",
        description:
          typeof value.description === "string" ? value.description : "",
        createdAt:
          typeof value.createdAt === "number" ? value.createdAt : Date.now(),
        updatedAt:
          typeof value.updatedAt === "number" ? value.updatedAt : Date.now(),
      }))
      .filter((item) => item.name.trim() && item.command.trim());
  } catch {
    return [];
  }
}

export function writeSavedCommands(items: SavedCommand[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    return;
  }
}

export function createSavedCommand(input: {
  name: string;
  command: string;
  arguments?: string;
  description?: string;
}): SavedCommand {
  const now = Date.now();
  return {
    id: `saved-${now}-${Math.random().toString(36).slice(2, 8)}`,
    name: input.name.trim(),
    command: input.command.trim(),
    arguments: (input.arguments || "").trim(),
    description: (input.description || "").trim(),
    createdAt: now,
    updatedAt: now,
  };
}
