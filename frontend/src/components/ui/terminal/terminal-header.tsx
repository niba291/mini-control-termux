"use client";

import { TEXT } from "@/config/texts";
import { ServiceRecord } from "@/utils/terminal";
import { Button } from "@/components/ui/buttons";
import { Dot } from "@/components/ui/feedback";

interface TerminalHeaderProps {
  displayCwd: string;
  activeService: ServiceRecord | null;
  error: string | null;
  commandsOpen: boolean;
  canClear: boolean;
  onToggleCommands: () => void;
  onClear: () => void;
  onStop: () => void;
}

export default function TerminalHeader({
  displayCwd,
  activeService,
  error,
  commandsOpen,
  canClear,
  onToggleCommands,
  onClear,
  onStop,
}: TerminalHeaderProps) {
  return (
    <div className="px-3 py-2 bg-terminal-panel border-b border-terminal-border flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-xs font-mono text-terminal-muted truncate">
          terminal — {displayCwd}
        </span>
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <span
          className={`flex items-center gap-1.5 text-[11px] font-mono ${
            activeService ? "text-terminal-green" : "text-terminal-muted"
          }`}
        >
          <Dot
            tone={activeService ? "success" : "muted"}
            pulse={!!activeService}
          />
          {activeService
            ? TEXT.terminal.runningStatus
            : TEXT.terminal.readyStatus}
        </span>
        {error && (
          <span className="text-[11px] text-terminal-red truncate max-w-55">
            {error}
          </span>
        )}
        <Button
          onClick={onToggleCommands}
          disabled={!!activeService}
          theme="terminal"
          variant="ghost"
          active={commandsOpen}
          size="xs"
          className="text-xs"
        >
          ★ {TEXT.terminal.savedTitle}
        </Button>
        <Button
          onClick={onClear}
          disabled={!canClear}
          theme="terminal"
          variant="ghost"
          size="xs"
          className="text-xs"
        >
          limpiar
        </Button>
        {activeService && (
          <Button
            onClick={onStop}
            theme="terminal"
            variant="dangerGhost"
            size="xs"
            className="text-xs font-medium"
          >
            detener
          </Button>
        )}
      </div>
    </div>
  );
}
