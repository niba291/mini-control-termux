/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useEffect, useRef, useState } from "react";
import { ENV } from "@/config/env";
import { readHistory, writeHistory } from "@/utils/terminal-history";

export function useTerminalHistory() {
  const [history, setHistory] = useState<string[]>([]);
  const historyIndexRef = useRef(-1);

  useEffect(() => {
    setHistory(readHistory());
  }, []);

  const pushHistory = (command: string) => {
    setHistory((current) => {
      if (current[current.length - 1] === command) return current;
      const next = [...current, command].slice(-ENV.terminalHistoryLimit);
      writeHistory(next);
      return next;
    });
  };

  const resetHistoryIndex = () => {
    historyIndexRef.current = -1;
  };

  const recall = (direction: "up" | "down"): string | null => {
    if (direction === "up") {
      if (history.length === 0) return null;
      const nextIndex =
        historyIndexRef.current === -1
          ? history.length - 1
          : Math.max(0, historyIndexRef.current - 1);
      historyIndexRef.current = nextIndex;
      return history[nextIndex];
    }

    if (historyIndexRef.current === -1) return null;
    const nextIndex = historyIndexRef.current + 1;
    if (nextIndex >= history.length) {
      historyIndexRef.current = -1;
      return "";
    }
    historyIndexRef.current = nextIndex;
    return history[nextIndex];
  };

  return { history, pushHistory, resetHistoryIndex, recall };
}
