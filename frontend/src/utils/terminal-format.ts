import { ENV } from "@/config/env";
import { TEXT } from "@/config/texts";
import { SavedCommand } from "@/utils/saved-commands";

export const PROMPT = TEXT.terminal.prompt;

export function formatDuration(
  startedAt: number,
  finishedAt: number | null
) {
  const end = finishedAt ?? Date.now();
  const ms = Math.max(0, end - startedAt);
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString(ENV.locale, { hour12: false });
}

export function savedCommandText(item: SavedCommand) {
  return [item.command, item.arguments].filter(Boolean).join(" ");
}
