"use client";

import { TEXT } from "@/config/texts";
import { ENV } from "@/config/env";
import ListItem from "@/components/ui/list-item";
import SectionLabel from "@/components/ui/section-label";

interface SidebarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  terminalOpen: boolean;
  onToggleTerminal: () => void;
}

export default function Sidebar({
  currentPath,
  onNavigate,
  terminalOpen,
  onToggleTerminal,
}: SidebarProps) {
  const atRoot = currentPath === ENV.initialPath;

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
          active={atRoot}
          activeVariant="primary"
          leading={<span className="text-base leading-none">🗂️</span>}
          onClick={() => onNavigate(ENV.initialPath)}
        >
          {TEXT.sidebar.drive}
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
      </nav>

      <div className="mx-5 my-3 border-t border-border" />

      <div className="px-5 py-1">
        <SectionLabel tone="subtle">{TEXT.sidebar.storage}</SectionLabel>
        <p className="mt-1 text-xs text-muted">{TEXT.sidebar.remoteServer}</p>
      </div>

      <div className="mt-auto px-5 py-4">
        <p className="text-[10px] text-subtle">
          {ENV.appTitle} · v{ENV.appVersion}
        </p>
      </div>
    </aside>
  );
}
