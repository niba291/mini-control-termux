"use client";

import { useCallback, useEffect, useState } from "react";
import { DockerContainer, listDockerContainers } from "@/utils/api";
import { TEXT } from "@/config/texts";

const REFRESH_INTERVAL_MS = 10_000;

export function useDockerContainers() {
  const [containers, setContainers] = useState<DockerContainer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async (background = false) => {
    if (!background) setLoading(true);

    try {
      const result = await listDockerContainers();
      setContainers(result.containers);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : TEXT.docker.errors.load);
    } finally {
      if (!background) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      try {
        const result = await listDockerContainers();
        if (!active) return;
        setContainers(result.containers);
        setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : TEXT.docker.errors.load);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void refresh();
    const interval = window.setInterval(
      () => void refresh(),
      REFRESH_INTERVAL_MS
    );

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  return { containers, loading, error, reload };
}
