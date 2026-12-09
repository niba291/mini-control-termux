"use client";

import { TEXT } from "@/config/texts";
import { ENV } from "@/config/env";
import { ListItem } from "@/components/ui/buttons";
import SectionLabel from "@/components/ui/section-label";
import { useSystemInfo } from "@/hooks/use-system-info";
import { useSettings } from "@/hooks/use-settings";
import { formatBytes } from "@/utils/media";
import { MainView } from "@/config/views";

interface SidebarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  view: MainView;
  onOpenView: (view: MainView) => void;
  terminalOpen: boolean;
  onToggleTerminal: () => void;
}

export default function Sidebar({
  currentPath,
  onNavigate,
  view,
  onOpenView,
  terminalOpen,
  onToggleTerminal,
}: SidebarProps) {
  const atRoot = currentPath === ENV.initialPath;
  const { info, error } = useSystemInfo();
  const { open: settingsOpen, openSettings } = useSettings();
  const memoryUsage = info?.memory
    ? Math.min(
        100,
        Math.round(
          (info.memory.used_bytes / Math.max(info.memory.total_bytes, 1)) * 100
        )
      )
    : null;
  const diskUsage = info?.disk
    ? Math.min(
        100,
        Math.round(
          (info.disk.used_bytes / Math.max(info.disk.total_bytes, 1)) * 100
        )
      )
    : null;
  const batteryCapacity = info?.battery?.capacity_percent ?? null;
  const batteryStatus = info?.battery?.status?.toLowerCase() ?? "";
  const batteryStatusLabel =
    batteryStatus === "charging"
      ? TEXT.sidebar.batteryCharging
      : batteryStatus === "discharging"
        ? TEXT.sidebar.batteryDischarging
        : batteryStatus === "full"
          ? TEXT.sidebar.batteryFull
          : batteryStatus === "not charging"
            ? TEXT.sidebar.batteryNotCharging
            : TEXT.sidebar.batteryUnknown;
  const batteryBar =
    batteryCapacity !== null && batteryCapacity <= 15
      ? "bg-danger-solid"
      : batteryCapacity !== null && batteryCapacity <= 35
        ? "bg-warning"
        : "bg-primary-solid";

  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col bg-sidebar border-r border-border">
      <div className="flex items-center gap-2.5 px-5 h-16 shrink-0">
        <span className="font-semibold text-foreground text-[15px]">
          {TEXT.sidebar.panel}
        </span>
      </div>

      <nav className="px-3 py-2 space-y-0.5">
        <ListItem
          size="lg"
          pill
          active={atRoot && view === "files"}
          activeVariant="primary"
          leading={<span className="text-base leading-none">🗂️</span>}
          onClick={() => onNavigate(ENV.initialPath)}
        >
          {TEXT.sidebar.drive}
        </ListItem>

        <ListItem
          size="lg"
          pill
          active={view === "docker"}
          activeVariant="neutral"
          leading={<span className="text-base leading-none">🐳</span>}
          onClick={() => onOpenView("docker")}
        >
          {TEXT.docker.title}
        </ListItem>

        <ListItem
          size="lg"
          pill
          active={view === "processes"}
          activeVariant="neutral"
          leading={<span className="text-base leading-none">📋</span>}
          onClick={() => onOpenView("processes")}
        >
          {TEXT.processes.title}
        </ListItem>

        <ListItem
          size="lg"
          pill
          active={terminalOpen}
          activeVariant="neutral"
          leading={<span className="text-base leading-none">⌨️</span>}
          onClick={onToggleTerminal}
        >
          {TEXT.common.terminal}
        </ListItem>

        <ListItem
          size="lg"
          pill
          active={view === "cron"}
          activeVariant="neutral"
          leading={<span className="text-base leading-none">🕒</span>}
          onClick={() => onOpenView("cron")}
        >
          {TEXT.cron.title}
        </ListItem>

        <ListItem
          size="lg"
          pill
          active={settingsOpen}
          activeVariant="neutral"
          leading={<span className="text-base leading-none">⚙️</span>}
          onClick={openSettings}
        >
          {TEXT.settings.title}
        </ListItem>
      </nav>

      <div className="mx-5 my-3 border-t border-border" />

      <div className="px-5 py-1">
        <SectionLabel tone="subtle">{TEXT.sidebar.storage}</SectionLabel>
        {info ? (
          <div className="mt-3 space-y-3 text-xs">
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground" title={info.hostname}>
                {info.hostname}
              </p>
              <p className="mt-0.5 truncate text-muted" title={`${info.os} ${info.arch}`}>
                {info.os} · {info.arch} · {info.cpu_count} CPU
              </p>
            </div>

            {info.memory && memoryUsage !== null && (
              <div>
                <div className="mb-1 flex items-center justify-between gap-2 text-muted">
                  <span>{TEXT.sidebar.memory}</span>
                  <span>
                    {formatBytes(info.memory.used_bytes)} / {formatBytes(info.memory.total_bytes)}
                  </span>
                </div>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-surface-active"
                  role="progressbar"
                  aria-label={TEXT.sidebar.memory}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={memoryUsage}
                >
                  <div
                    className="h-full rounded-full bg-primary-solid"
                    style={{ width: `${memoryUsage}%` }}
                  />
                </div>
              </div>
            )}

            {info.battery && batteryCapacity !== null && (
              <div>
                <div className="mb-1 flex items-center justify-between gap-2 text-muted">
                  <span>{TEXT.sidebar.battery}</span>
                  <span>
                    {batteryCapacity}% · {batteryStatusLabel}
                  </span>
                </div>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-surface-active"
                  role="progressbar"
                  aria-label={TEXT.sidebar.battery}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={batteryCapacity}
                  aria-valuetext={`${batteryCapacity}% · ${batteryStatusLabel}`}
                >
                  <div
                    className={`h-full rounded-full ${batteryBar}`}
                    style={{ width: `${batteryCapacity}%` }}
                  />
                </div>
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between gap-2 text-muted">
                <span>{TEXT.sidebar.disk}</span>
                {info.disk ? (
                  <span>
                    {formatBytes(info.disk.used_bytes)} / {formatBytes(info.disk.total_bytes)}
                  </span>
                ) : (
                  <span>{TEXT.sidebar.diskUnavailable}</span>
                )}
              </div>
              {info.disk && diskUsage !== null && (
                <>
                  <div
                    className="h-1.5 overflow-hidden rounded-full bg-surface-active"
                    role="progressbar"
                    aria-label={TEXT.sidebar.disk}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={diskUsage}
                  >
                    <div
                      className="h-full rounded-full bg-primary-solid"
                      style={{ width: `${diskUsage}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-subtle">
                    {formatBytes(info.disk.available_bytes)} {TEXT.sidebar.available}
                  </p>
                </>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-1 text-xs text-muted">
            {error ? TEXT.sidebar.systemUnavailable : TEXT.sidebar.loadingSystem}
          </p>
        )}
      </div>

      <div className="mt-auto px-5 py-4">
        <p className="text-[10px] text-subtle">
          {ENV.appTitle} · v{ENV.appVersion}
        </p>
      </div>
    </aside>
  );
}
