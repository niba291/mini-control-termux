"use client";

import { useEffect, useState } from "react";
import { getSystemInfo, SystemInfo } from "@/utils/api";

const REFRESH_INTERVAL_MS = 30_000;

export function useSystemInfo() {
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      try {
        const result = await getSystemInfo();
        if (!active) return;
        setInfo(result);
        setError(false);
      } catch {
        if (active) setError(true);
      }
    };

    void refresh();
    const interval = window.setInterval(() => void refresh(), REFRESH_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  return { info, error };
}