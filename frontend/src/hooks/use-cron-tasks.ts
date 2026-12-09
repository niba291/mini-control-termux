"use client";

import { useCallback } from "react";
import {
  createCronTask,
  CronTasksResponse,
  deleteCronTask,
  listCronTasks,
} from "@/utils/api";
import { TEXT } from "@/config/texts";
import { usePolledResource } from "@/hooks/use-polled-resource";

const REFRESH_INTERVAL_MS = 10_000;
const EMPTY: CronTasksResponse = { tasks: [] };

export function useCronTasks() {
  const { data, loading, error, reload } = usePolledResource(
    listCronTasks,
    EMPTY,
    REFRESH_INTERVAL_MS,
    TEXT.cron.errors.load
  );

  const createTask = useCallback(
    async (input: { name: string; schedule: string; command: string }) => {
      await createCronTask(input);
      await reload(true);
    },
    [reload]
  );

  const removeTask = useCallback(
    async (name: string) => {
      await deleteCronTask(name);
      await reload(true);
    },
    [reload]
  );

  return {
    tasks: data.tasks,
    loading,
    error,
    reload,
    createTask,
    removeTask,
  };
}
