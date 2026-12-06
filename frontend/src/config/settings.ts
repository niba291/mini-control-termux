import { ENV } from "@/config/env";

export type ThemeMode = "system" | "light" | "dark";

export interface Settings {
  theme: ThemeMode;
  keyboardNavigation: boolean;
  swipeNavigation: boolean;
  terminalShortcuts: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  keyboardNavigation: true,
  swipeNavigation: true,
  terminalShortcuts: true,
};

export const SETTINGS_STORAGE_KEY = `${ENV.storagePrefix}:settings`;

function isThemeMode(value: unknown): value is ThemeMode {
  return value === "system" || value === "light" || value === "dark";
}

export function readStoredSettings(): Settings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;

  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;

    const parsed = JSON.parse(raw) as Partial<Settings>;

    return {
      theme: isThemeMode(parsed.theme) ? parsed.theme : DEFAULT_SETTINGS.theme,
      keyboardNavigation:
        typeof parsed.keyboardNavigation === "boolean"
          ? parsed.keyboardNavigation
          : DEFAULT_SETTINGS.keyboardNavigation,
      swipeNavigation:
        typeof parsed.swipeNavigation === "boolean"
          ? parsed.swipeNavigation
          : DEFAULT_SETTINGS.swipeNavigation,
      terminalShortcuts:
        typeof parsed.terminalShortcuts === "boolean"
          ? parsed.terminalShortcuts
          : DEFAULT_SETTINGS.terminalShortcuts,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function resolveTheme(theme: ThemeMode): "light" | "dark" {
  if (theme === "light" || theme === "dark") return theme;
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function buildThemeScript(): string {
  return `(function(){try{var raw=localStorage.getItem(${JSON.stringify(
    SETTINGS_STORAGE_KEY
  )});var theme="system";if(raw){var parsed=JSON.parse(raw);if(parsed&&typeof parsed.theme==="string")theme=parsed.theme}if(theme!=="light"&&theme!=="dark"){theme=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.setAttribute("data-theme",theme)}catch(e){}})()`;
}
