"use client";

import { RefObject } from "react";
import { TEXT } from "@/config/texts";
import { CommandEntry } from "@/utils/terminal-types";
import { formatDuration, formatTime, PROMPT } from "@/utils/terminal-format";
import { Button } from "@/components/ui/buttons";

interface TerminalOutputProps {
  commands: CommandEntry[];
  scrollRef: RefObject<HTMLDivElement | null>;
  atBottom: boolean;
  onScroll: () => void;
  onScrollToBottom: () => void;
}

export default function TerminalOutput({
  commands,
  scrollRef,
  atBottom,
  onScroll,
  onScrollToBottom,
}: TerminalOutputProps) {
  return (
    <div className="relative flex-1 min-h-0">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="h-full overflow-y-auto p-4 font-mono text-sm text-terminal-text space-y-3"
      >
        {commands.length === 0 && (
          <div className="text-terminal-muted text-xs space-y-1">
            <p>Escribe un comando y pulsa Enter.</p>
            <p>↑ / ↓ historial · Ctrl+L limpiar · Ctrl+C detener</p>
          </div>
        )}

        {commands.map((cmd) => (
          <div key={cmd.id} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className="text-terminal-muted">
                {formatTime(cmd.startedAt)}
              </span>
              <span className="text-terminal-green">{PROMPT}</span>
              <span className="text-terminal-yellow break-all">
                {cmd.command}
              </span>
              {cmd.status === "running" && (
                <span className="text-terminal-blue animate-pulse">
                  ejecutando… · {formatDuration(cmd.startedAt, null)}
                </span>
              )}
              {cmd.status === "exited" && (
                <span
                  className={
                    cmd.exitCode === 0
                      ? "text-terminal-muted"
                      : "text-terminal-orange"
                  }
                >
                  finalizado
                  {cmd.exitCode != null ? ` · código ${cmd.exitCode}` : ""} ·{" "}
                  {formatDuration(cmd.startedAt, cmd.finishedAt)}
                </span>
              )}
              {cmd.status === "failed" && (
                <span className="text-terminal-red">
                  error · {formatDuration(cmd.startedAt, cmd.finishedAt)}
                </span>
              )}
            </div>

            {cmd.logs.length > 0 && (
              <div className="ml-5 border-l border-terminal-border pl-3">
                {cmd.logs.map((line) => (
                  <div
                    key={line.seq}
                    className={`text-[12px] leading-relaxed whitespace-pre-wrap wrap-break-word ${
                      line.stream === "stderr"
                        ? "text-terminal-red"
                        : "text-terminal-text"
                    }`}
                  >
                    {line.line || "\u00a0"}
                  </div>
                ))}
              </div>
            )}

            {cmd.status === "failed" && cmd.logs.length === 0 && (
              <div className="ml-5 text-[12px] text-terminal-red">
                {cmd.errorMessage || TEXT.terminal.noCommandStarted}
              </div>
            )}

            {cmd.status === "running" && cmd.logs.length === 0 && (
              <div className="ml-5 text-[12px] text-terminal-muted">
                esperando salida…
              </div>
            )}
          </div>
        ))}
      </div>

      {!atBottom && (
        <Button
          theme="terminal"
          variant="secondary"
          size="xs-wide"
          pill
          className="absolute bottom-3 right-4 shadow-lg"
          onClick={onScrollToBottom}
        >
          {TEXT.terminal.toBottom}
        </Button>
      )}
    </div>
  );
}
