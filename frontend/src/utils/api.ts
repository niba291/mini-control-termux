import { ENV } from "@/config/env";

export const API_BASE_URL = ENV.apiBaseUrl;

export interface FileEntry {
  name: string;
  path: string;
  is_dir: boolean;
  size: number;
  modified: number | null;
}

export interface ListResponse {
  path: string;
  entries: FileEntry[];
}

export interface SystemInfo {
  hostname: string;
  os: string;
  arch: string;
  kernel: string;
  cpu_count: number;
  uptime_seconds?: number;
  load_average?: [number, number, number];
  memory?: {
    total_bytes: number;
    available_bytes: number;
    used_bytes: number;
  };
  disk?: {
    total_bytes: number;
    available_bytes: number;
    used_bytes: number;
  };
  battery?: {
    capacity_percent: number;
    status?: string;
  };
  temperature_celsius?: number;
}

export interface UploadProgress {
  loaded: number;
  total: number;
  percent: number;
}

async function requestJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const res = await fetch(input.toString(), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Error de API ${res.status}: ${text || res.statusText}`);
  }

  return (await res.json()) as T;
}

export async function listFiles(path?: string): Promise<ListResponse> {
  const url = new URL(`${API_BASE_URL}/api/files`);
  if (path) {
    url.searchParams.set("path", path);
  }
  return requestJson<ListResponse>(url);
}

export async function getSystemInfo(): Promise<SystemInfo> {
  return requestJson<SystemInfo>(`${API_BASE_URL}/api/system/info`, {
    cache: "no-store",
  });
}

export async function getFileContent(path: string): Promise<string> {
  const url = new URL(`${API_BASE_URL}/api/files/content`);
  url.searchParams.set("path", path);

  const res = await fetch(url.toString());
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Error de API ${res.status}: ${text || res.statusText}`);
  }

  return res.text();
}

export async function saveFileContent(
  path: string,
  content: string,
  overwrite = true
): Promise<void> {
  const url = new URL(`${API_BASE_URL}/api/files/content`);
  url.searchParams.set("path", path);
  if (overwrite) {
    url.searchParams.set("overwrite", "true");
  }

  const res = await fetch(url.toString(), {
    method: "PUT",
    headers: { "Content-Type": "text/plain" },
    body: content,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Error de API ${res.status}: ${text || res.statusText}`);
  }
}

export async function createDirectory(path: string): Promise<void> {
  const url = new URL(`${API_BASE_URL}/api/files/mkdir`);
  url.searchParams.set("path", path);

  const res = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Error de API ${res.status}: ${text || res.statusText}`);
  }
}

export async function uploadFile(
  path: string,
  file: File,
  onProgress?: (progress: UploadProgress) => void
): Promise<void> {
  const url = new URL(`${API_BASE_URL}/api/files/content`);
  url.searchParams.set("path", path);
  url.searchParams.set("overwrite", "true");

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url.toString(), true);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");

    xhr.upload.onprogress = (event) => {
      const total = event.total || file.size;
      onProgress?.({
        loaded: event.loaded,
        total,
        percent: total > 0 ? Math.min(100, Math.round((event.loaded / total) * 100)) : 0,
      });
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.({ loaded: file.size, total: file.size, percent: 100 });
        resolve();
      } else {
        reject(new Error(`Error de API ${xhr.status}: ${xhr.responseText || xhr.statusText}`));
      }
    };

    xhr.onerror = () => reject(new Error("No se pudo conectar con el servidor"));
    xhr.onabort = () => reject(new Error("Subida cancelada"));
    xhr.send(file);
  });
}

export async function renameFile(
  from: string,
  to: string
): Promise<void> {
  const url = new URL(`${API_BASE_URL}/api/files/rename`);
  url.searchParams.set("from", from);
  url.searchParams.set("to", to);

  const res = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Error de API ${res.status}: ${text || res.statusText}`);
  }
}

export async function deleteFile(
  path: string,
  recursive = false
): Promise<void> {
  const url = new URL(`${API_BASE_URL}/api/files`);
  url.searchParams.set("path", path);
  if (recursive) {
    url.searchParams.set("recursive", "true");
  }

  const res = await fetch(url.toString(), {
    method: "DELETE",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Error de API ${res.status}: ${text || res.statusText}`);
  }
}

export async function downloadFile(
  path: string,
  filename?: string
): Promise<void> {
  const url = new URL(`${API_BASE_URL}/api/files/content`);
  url.searchParams.set("path", path);

  const res = await fetch(url.toString());
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Error de API ${res.status}: ${text || res.statusText}`);
  }

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = filename || path.split("/").pop() || "descarga";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(blobUrl);
}
