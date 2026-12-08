import { DockerContainer } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { DotTone } from "@/components/ui/feedback";

export type DockerAction = "start" | "stop" | "restart";

const STATE_LABELS: Record<string, string> = {
  running: TEXT.docker.states.running,
  exited: TEXT.docker.states.exited,
  paused: TEXT.docker.states.paused,
  restarting: TEXT.docker.states.restarting,
  created: TEXT.docker.states.created,
  dead: TEXT.docker.states.dead,
};

const STATE_TONES: Record<string, DotTone> = {
  running: "success",
  exited: "muted",
  paused: "warning",
  restarting: "warning",
  created: "primary",
  dead: "danger",
};

const BUSY_LABELS: Record<DockerAction, string> = {
  start: TEXT.docker.actions.starting,
  stop: TEXT.docker.actions.stopping,
  restart: TEXT.docker.actions.restarting,
};

export function containerStateLabel(state: string): string {
  return STATE_LABELS[state] ?? TEXT.docker.states.unknown;
}

export function containerStateTone(state: string): DotTone {
  return STATE_TONES[state] ?? "primary";
}

export function containerActionLabel(action: DockerAction): string {
  return BUSY_LABELS[action];
}

export function isContainerActive(container: DockerContainer): boolean {
  return container.state === "running" || container.state === "restarting";
}
