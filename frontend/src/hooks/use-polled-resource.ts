"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function usePolledResource<T>(
  load: () => Promise<T>,
  initial: T,
  intervalMs: number,
  errorMessage: string
) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadRef = useRef(load);
  const errorRef = useRef(errorMessage);

  useEffect(() => {
    loadRef.current = load;
    errorRef.current = errorMessage;
  }, [load, errorMessage]);

  const reload = useCallback(async (background = false) => {
    if (!background) setLoading(true);

    try {
      const result = await loadRef.current();
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : errorRef.current);
    } finally {
      if (!background) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      try {
        const result = await loadRef.current();
        if (!active) return;
        setData(result);
        setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : errorRef.current);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void refresh();
    const interval = window.setInterval(
      () => void refresh(),
      intervalMs
    );

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [intervalMs]);

  return { data, loading, error, reload };
}
