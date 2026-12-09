"use client";

import { listProcesses, ProcessesResponse } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { usePolledResource } from "@/hooks/use-polled-resource";

const REFRESH_INTERVAL_MS = 5_000;
const EMPTY: ProcessesResponse = { count: 0, processes: [] };

export function useProcesses() {
  const { data, loading, error, reload } = usePolledResource(
    listProcesses,
    EMPTY,
    REFRESH_INTERVAL_MS,
    TEXT.processes.errors.load
  );

  return { processes: data.processes, loading, error, reload };
}
