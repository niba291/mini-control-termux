import { ENV } from "@/config/env";

export type ShortcutId =
  | "media:previous"
  | "media:next"
  | "media:fullscreen"
  | "video:rewind"
  | "video:forward"
  | "terminal:historyUp"
  | "terminal:historyDown"
  | "terminal:clear"
  | "terminal:stop"
  | "terminal:save"
  | "terminal:autocomplete"
  | "close";

export interface ShortcutDefinition {
  id: ShortcutId;
  label: string;
  defaultKey: string;
}

export const SHORTCUTS: ShortcutDefinition[] = [
  { id: "media:previous", label: "Medio anterior", defaultKey: "ArrowLeft" },
  { id: "media:next", label: "Medio siguiente", defaultKey: "ArrowRight" },
  {
    id: "media:fullscreen",
    label: "Pantalla completa",
    defaultKey: "f",
  },
  { id: "video:rewind", label: "Retroceder 5 s", defaultKey: "j" },
  { id: "video:forward", label: "Avanzar 5 s", defaultKey: "l" },
  {
    id: "terminal:historyUp",
    label: "Historial anterior",
    defaultKey: "ArrowUp",
  },
  {
    id: "terminal:historyDown",
    label: "Historial siguiente",
    defaultKey: "ArrowDown",
  },
  { id: "terminal:clear", label: "Limpiar terminal", defaultKey: "Ctrl+L" },
  { id: "terminal:stop", label: "Detener comando", defaultKey: "Ctrl+C" },
  { id: "terminal:save", label: "Guardar comando", defaultKey: "Ctrl+S" },
  {
    id: "terminal:autocomplete",
    label: "Autocompletar comando",
    defaultKey: "Tab",
  },
  { id: "close", label: "Cerrar", defaultKey: "Escape" },
];

export const DEFAULT_SHORTCUTS = SHORTCUTS.reduce(
  (acc, shortcut) => ({ ...acc, [shortcut.id]: shortcut.defaultKey }),
  {} as Record<ShortcutId, string>
);

export const SHORTCUTS_STORAGE_KEY = `${ENV.storagePrefix}:shortcuts`;

export type ShortcutOverrides = Partial<Record<ShortcutId, string>>;

export function readStoredShortcuts(): ShortcutOverrides {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.localStorage.getItem(SHORTCUTS_STORAGE_KEY);
    if (!raw) return {};

    const parsed = JSON.parse(raw) as ShortcutOverrides;

    const overrides: ShortcutOverrides = {};
    for (const shortcut of SHORTCUTS) {
      const value = parsed[shortcut.id];
      overrides[shortcut.id] = typeof value === "string" ? value : shortcut.defaultKey;
    }

    return overrides;
  } catch {
    return {};
  }
}

export function writeStoredShortcuts(overrides: ShortcutOverrides): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    return;
  }
}

export function resolveShortcut(
  id: ShortcutId,
  overrides: ShortcutOverrides
): string {
  const value = overrides[id];
  if (value) return value;
  const shortcut = SHORTCUTS.find((item) => item.id === id);
  return shortcut ? shortcut.defaultKey : "Escape";
}

export interface ShortcutEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

export function matchesShortcut(
  event: ShortcutEventLike,
  combo: string
): boolean {
  const trimmed = combo.trim().toLowerCase();
  const separatorIndex = trimmed.lastIndexOf("+");
  const key = (
    separatorIndex >= 0 ? trimmed.slice(separatorIndex + 1) : trimmed
  ).toLowerCase();
  const modifier = separatorIndex >= 0 ? trimmed.slice(0, separatorIndex) : "";

  const hasModifier = Boolean(event.ctrlKey || event.metaKey);
  const modifierOk =
    modifier === ""
      ? !hasModifier
      : modifier === "ctrl" || modifier === "control"
        ? hasModifier
        : Boolean(event.metaKey);

  return Boolean(key) && event.key.toLowerCase() === key && modifierOk && !event.altKey;
}

export function comboFromEvent(
  event: ShortcutEventLike
): string {
  const hasModifier = Boolean(event.ctrlKey || event.metaKey);
  const key = hasModifier ? event.key.toUpperCase() : event.key;
  return hasModifier ? `Ctrl+${key}` : key;
}
