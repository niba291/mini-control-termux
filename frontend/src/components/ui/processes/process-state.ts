import { TEXT } from "@/config/texts";
import { DotTone } from "@/components/ui/feedback";

const STATE_LABELS: Record<string, string> = {
  R: TEXT.processes.states.running,
  S: TEXT.processes.states.sleeping,
  D: TEXT.processes.states.disk,
  I: TEXT.processes.states.idle,
  T: TEXT.processes.states.stopped,
  t: TEXT.processes.states.stopped,
  Z: TEXT.processes.states.zombie,
  X: TEXT.processes.states.dead,
  x: TEXT.processes.states.dead,
  K: TEXT.processes.states.shuttingDown,
  P: TEXT.processes.states.parked,
};

const STATE_TONES: Record<string, DotTone> = {
  R: "success",
  S: "muted",
  D: "warning",
  I: "muted",
  T: "warning",
  t: "warning",
  Z: "danger",
  X: "danger",
  x: "danger",
  K: "warning",
  P: "muted",
};

export function processStateLabel(state: string): string {
  return STATE_LABELS[state] ?? TEXT.processes.states.unknown;
}

export function processStateTone(state: string): DotTone {
  return STATE_TONES[state] ?? "muted";
}
