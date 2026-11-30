const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://192.168.1.59:8080";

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

async function request<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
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
  return request<ListResponse>(url);
}
