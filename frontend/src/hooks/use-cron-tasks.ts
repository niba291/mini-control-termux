"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CronTask,
  createCronTask,
  deleteCronTask,
  listCronTasks,
} from "@/utils/api";
import { TEXT } from "@/config/texts";

const REFRESH_INTERVAL_MS = 10_000;

export function useCronTasks() {
  const [tasks, setTasks] = useState<CronTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async (background = false) => {
    if (!background) setLoading(true);

    try {
      const result = await listCronTasks();
      setTasks(result.tasks);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : TEXT.cron.errors.load);
    } finally {
      if (!background) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      try {
        const result = await listCronTasks();
        if (!active) return;
        setTasks(result.tasks);
        setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : TEXT.cron.errors.load);
        }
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

  const createTask = useCallback(
    async (input: { name: string; schedule: string; command: string }) => {
      await createCronTask(input);
      await reload(true);
    },
    [reload]
  );

  const removeTask = useCallback(async (name: string) => {
    await deleteCronTask(name);
    await reload(true);
  }, [reload]);

  return { tasks, loading, error, reload, createTask, removeTask };
}
