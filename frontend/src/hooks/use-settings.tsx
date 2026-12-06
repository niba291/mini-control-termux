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

interface SettingsContextValue {
  settings: Settings;
  updateSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  resetSettings: () => void;
  open: boolean;
  openSettings: () => void;
  closeSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(readStoredSettings);
  const [open, setOpen] = useState(false);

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

  const updateSetting = useCallback(
    <K extends keyof Settings,>(key: K, value: Settings[K]) => {
      setSettings((current) => ({ ...current, [key]: value }));
    },
    []
  );

  const resetSettings = useCallback(() => setSettings(DEFAULT_SETTINGS), []);
  const openSettings = useCallback(() => setOpen(true), []);
  const closeSettings = useCallback(() => setOpen(false), []);

  const value = useMemo(
    () => ({
      settings,
      updateSetting,
      resetSettings,
      open,
      openSettings,
      closeSettings,
    }),
    [settings, updateSetting, resetSettings, open, openSettings, closeSettings]
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error("useSettings must be used within SettingsProvider");
  }
  return context;
}
