"use client";

import { ReactNode } from "react";
import { TEXT } from "@/config/texts";
import { ThemeMode } from "@/config/settings";
import { useSettings } from "@/hooks/use-settings";
import { Button } from "@/components/ui/buttons";
import Switch from "@/components/ui/switch";
import SectionLabel from "@/components/ui/section-label";

const THEMES: { value: ThemeMode; label: string; icon: string }[] = [
  { value: "system", label: TEXT.settings.themes.system, icon: "🖥️" },
  { value: "light", label: TEXT.settings.themes.light, icon: "☀️" },
  { value: "dark", label: TEXT.settings.themes.dark, icon: "🌙" },
];

type ControlKey =
  | "keyboardNavigation"
  | "swipeNavigation"
  | "terminalShortcuts";

const CONTROLS: { key: ControlKey; label: string; hint: string }[] = [
  {
    key: "keyboardNavigation",
    label: TEXT.settings.keyboardNavigation,
    hint: TEXT.settings.keyboardNavigationHint,
  },
  {
    key: "swipeNavigation",
    label: TEXT.settings.swipeNavigation,
    hint: TEXT.settings.swipeNavigationHint,
  },
  {
    key: "terminalShortcuts",
    label: TEXT.settings.terminalShortcuts,
    hint: TEXT.settings.terminalShortcutsHint,
  },
];

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["←", "→"], label: TEXT.settings.shortcutMedia },
  { keys: ["Esc"], label: TEXT.settings.shortcutClose },
  { keys: ["↑", "↓"], label: TEXT.settings.shortcutHistory },
  { keys: ["Tab"], label: TEXT.settings.shortcutComplete },
  { keys: ["Ctrl", "L"], label: TEXT.settings.shortcutClear },
  { keys: ["Ctrl", "C"], label: TEXT.settings.shortcutStop },
  { keys: ["Ctrl", "S"], label: TEXT.settings.shortcutSave },
];

function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 md:p-6">
      {children}
    </section>
  );
}

export default function SettingsPanel() {
  const { settings, updateSetting, resetSettings } = useSettings();

  return (
    <div className="space-y-4">
      <SettingsCard>
        <SectionLabel>{TEXT.settings.appearance}</SectionLabel>
        <p className="mt-1 text-xs text-muted">{TEXT.settings.themeHint}</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {THEMES.map((theme) => {
            const active = settings.theme === theme.value;

            return (
              <Button
                key={theme.value}
                variant="secondary"
                active={active}
                size="none"
                className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-xs"
                onClick={() => updateSetting("theme", theme.value)}
                aria-pressed={active}
              >
                <span className="text-lg leading-none">{theme.icon}</span>
                {theme.label}
              </Button>
            );
          })}
        </div>
      </SettingsCard>

      <SettingsCard>
        <SectionLabel>{TEXT.settings.controls}</SectionLabel>
        <p className="mt-1 text-xs text-muted">{TEXT.settings.controlsHint}</p>
        <div className="mt-3 divide-y divide-border-subtle">
          {CONTROLS.map((control) => (
            <div
              key={control.key}
              className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
            >
              <div className="min-w-0">
                <p className="text-sm text-foreground">{control.label}</p>
                <p className="mt-0.5 text-[11px] text-muted">{control.hint}</p>
              </div>
              <Switch
                checked={settings[control.key]}
                label={control.label}
                onCheckedChange={(value) =>
                  updateSetting(control.key, value)
                }
              />
            </div>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard>
        <SectionLabel>{TEXT.settings.shortcuts}</SectionLabel>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {SHORTCUTS.map((shortcut) => (
            <div
              key={shortcut.label}
              className="flex items-center justify-between gap-3 rounded-lg bg-surface-muted px-3 py-2 text-xs"
            >
              <span className="text-muted-strong">{shortcut.label}</span>
              <span className="flex shrink-0 items-center gap-1">
                {shortcut.keys.map((key) => (
                  <kbd
                    key={key}
                    className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted-strong"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
            </div>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted">{TEXT.settings.autosave}</p>
          <Button variant="secondary" size="sm" onClick={resetSettings}>
            {TEXT.settings.reset}
          </Button>
        </div>
      </SettingsCard>
    </div>
  );
}
