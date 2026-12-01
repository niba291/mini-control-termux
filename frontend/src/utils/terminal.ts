import { ENV } from "@/config/env";
import { API_BASE_URL } from "@/utils/api";

export interface ServiceRecord {
  name: string;
  command: string;
  cwd: string;
  pid: number | null;
  started_at: number;
  status:
    | { state: "running" }
    | { state: "exited"; code: number | null }
    | { state: "failed"; error: string };
}

export interface LogLine {
  seq: number;
  stream: "stdout" | "stderr";
  line: string;
}

export interface StartRequest {
  name: string;
  command: string;
  cwd?: string;
}

export async function listServices(): Promise<ServiceRecord[]> {
  const res = await fetch(`${API_BASE_URL}/api/services`);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Error de API ${res.status}: ${text || res.statusText}`);
  }
  const data = (await res.json()) as { services: ServiceRecord[] };
  return data.services;
}

export async function startService(request: StartRequest): Promise<ServiceRecord> {
  const res = await fetch(`${API_BASE_URL}/api/services`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Error de API ${res.status}: ${text || res.statusText}`);
  }
  return (await res.json()) as ServiceRecord;
}

export async function stopService(name: string): Promise<ServiceRecord> {
  const res = await fetch(`${API_BASE_URL}/api/services/${encodeURIComponent(name)}/stop`, {
    method: "POST",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Error de API ${res.status}: ${text || res.statusText}`);
  }
  return (await res.json()) as ServiceRecord;
}

export async function deleteService(name: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/services/${encodeURIComponent(name)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Error de API ${res.status}: ${text || res.statusText}`);
  }
}

export async function getServiceLogs(
  name: string,
  lines = ENV.terminalLogLines
): Promise<LogLine[]> {
  const url = new URL(`${API_BASE_URL}/api/services/${encodeURIComponent(name)}/logs`);
  url.searchParams.set("lines", String(lines));
  const res = await fetch(url.toString());
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Error de API ${res.status}: ${text || res.statusText}`);
  }
  const data = (await res.json()) as { lines: LogLine[] };
  return data.lines;
}

export function makeServiceName(command: string): string {
  const safe = command
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const suffix = Date.now().toString(36);
  return `cmd-${safe || "x"}-${suffix}`;
}
