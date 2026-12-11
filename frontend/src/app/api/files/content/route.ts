import { NextRequest } from "next/server";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8080";

function backendUrl(request: NextRequest) {
  const url = new URL("/api/files/content", BACKEND_URL);
  request.nextUrl.searchParams.forEach((value, key) => {
    url.searchParams.set(key, value);
  });
  return url;
}

function requestHeaders(request: NextRequest, method: "GET" | "HEAD" | "PUT") {
  const headers = new Headers();

  if (method === "PUT") {
    headers.set(
      "content-type",
      request.headers.get("content-type") ?? "application/octet-stream"
    );
    return headers;
  }

  for (const name of [
    "range",
    "if-range",
    "if-none-match",
    "if-modified-since",
  ]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  return headers;
}

async function proxy(
  request: NextRequest,
  method: "GET" | "HEAD" | "PUT"
) {
  const response = await fetch(backendUrl(request), {
    method,
    headers: requestHeaders(request, method),
    body: method === "PUT" ? request.body : undefined,
    duplex: method === "PUT" ? "half" : undefined,
    cache: "no-store",
    redirect: "manual",
  } as RequestInit & { duplex?: "half" });

  return new Response(method === "HEAD" ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

export async function GET(request: NextRequest) {
  return proxy(request, "GET");
}

export async function HEAD(request: NextRequest) {
  return proxy(request, "HEAD");
}

export async function PUT(request: NextRequest) {
  return proxy(request, "PUT");
}
