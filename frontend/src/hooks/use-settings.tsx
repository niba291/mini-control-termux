"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_SETTINGS,
  readStoredSettings,
  resolveTheme,
  SETTINGS_STORAGE_KEY,
  Settings,
} from "@/config/settings";
import {
  DEFAULT_SHORTCUTS,
  SHORTCUTS,
  ShortcutId,
  ShortcutOverrides,
  readStoredShortcuts,
  writeStoredShortcuts,
} from "@/config/shortcuts";

interface SettingsContextValue {
  settings: Settings;
  updateSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  resetSettings: () => void;
  open: boolean;
  openSettings: () => void;
  closeSettings: () => void;
  shortcuts: Record<ShortcutId, string>;
  updateShortcut: (id: ShortcutId, combo: string) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(readStoredSettings);
  const [open, setOpen] = useState(false);
  const [shortcuts, setShortcuts] = useState<Record<ShortcutId, string>>(() => {
    const overrides = readStoredShortcuts();
    const resolved: Record<ShortcutId, string> = {} as Record<ShortcutId, string>;
    for (const shortcut of SHORTCUTS) {
      resolved[shortcut.id] = resolveShortcutValue(shortcut.id, overrides);
    }
    return resolved;
  });

  useIsomorphicLayoutEffect(() => {
    const root = document.documentElement;
    const apply = () =>
      root.setAttribute("data-theme", resolveTheme(settings.theme));

    apply();

    if (settings.theme !== "system") return;

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [settings.theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify(settings)
      );
    } catch {
      return;
    }
  }, [settings]);

  useEffect(() => {
    const overrides: ShortcutOverrides = {};
    for (const shortcut of SHORTCUTS) {
      overrides[shortcut.id] = shortcuts[shortcut.id];
    }
    writeStoredShortcuts(overrides);
  }, [shortcuts]);

  const updateSetting = useCallback(
    <K extends keyof Settings>(key: K, value: Settings[K]) => {
      setSettings((current) => ({ ...current, [key]: value }));
    },
    []
  );

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    setShortcuts(DEFAULT_SHORTCUTS);
  }, []);

  const openSettings = useCallback(() => setOpen(true), []);
  const closeSettings = useCallback(() => setOpen(false), []);

  const updateShortcut = useCallback((id: ShortcutId, combo: string) => {
    setShortcuts((current) => ({ ...current, [id]: combo }));
  }, []);

  const value = useMemo(
    () => ({
      settings,
      updateSetting,
      resetSettings,
      open,
      openSettings,
      closeSettings,
      shortcuts,
      updateShortcut,
    }),
    [settings, updateSetting, resetSettings, open, openSettings, closeSettings, shortcuts, updateShortcut]
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

function resolveShortcutValue(
  id: ShortcutId,
  overrides: ShortcutOverrides
): string {
  const shortcut = SHORTCUTS.find((item) => item.id === id);
  const value = overrides[id];
  if (value) return value;
  return shortcut ? shortcut.defaultKey : "Escape";
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error("useSettings must be used within SettingsProvider");
  }
  return context;
}
