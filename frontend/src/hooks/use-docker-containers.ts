"use client";

import { DockerContainersResponse, listDockerContainers } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { usePolledResource } from "@/hooks/use-polled-resource";

const REFRESH_INTERVAL_MS = 10_000;
const EMPTY: DockerContainersResponse = { containers: [] };

export function useDockerContainers() {
  const { data, loading, error, reload } = usePolledResource(
    listDockerContainers,
    EMPTY,
    REFRESH_INTERVAL_MS,
    TEXT.docker.errors.load
  );

  return { containers: data.containers, loading, error, reload };
}
