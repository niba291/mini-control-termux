"use client";

import { TEXT } from "@/config/texts";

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
  const atRoot = currentPath === "/";

  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col bg-white dark:bg-zinc-950 border-r border-zinc-200 dark:border-zinc-800">
      <div className="flex items-center gap-2.5 px-5 h-16 shrink-0">
        <span className="font-semibold text-zinc-800 dark:text-zinc-100 text-[15px]">
          {TEXT.sidebar.panel}
        </span>
      </div>

      <nav className="px-3 py-2 space-y-0.5">
        <button
          onClick={() => onNavigate("/")}
          className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm transition-colors ${
            atRoot
              ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 font-medium"
              : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          }`}
        >
          <span className="text-base leading-none">🗂️</span>
          {TEXT.sidebar.drive}
        </button>

        <button
          onClick={onToggleTerminal}
          className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm transition-colors ${
            terminalOpen
              ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white font-medium"
              : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          }`}
        >
          <span className="text-base leading-none">⌨️</span>
          {TEXT.common.terminal}
        </button>
      </nav>

      <div className="mx-5 my-3 border-t border-zinc-200 dark:border-zinc-800" />

      <div className="px-5 py-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
          {TEXT.sidebar.storage}
        </p>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          {TEXT.sidebar.remoteServer}
        </p>
      </div>

      <div className="mt-auto px-5 py-4">
        <p className="text-[10px] text-zinc-400">
          Mini Control Terminal · v0.1
        </p>
      </div>
    </aside>
  );
}
