const DEFAULT_REQUEST_TIMEOUT_MS = 12_000;

function resolveApiBase(): string {
  const configured = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim().replace(/\/$/, "");
  if (!configured) return "";

  // AI Studio and container defaults export NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
  // for the standalone Python API, whereas this Next.js app serves /api/v1/* on the same origin.
  if (/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:8000)?$/i.test(configured)) {
    return "";
  }

  if (typeof window !== "undefined") {
    try {
      const target = new URL(configured);
      const isLocalTarget = target.hostname === "localhost" || target.hostname === "127.0.0.1";
      const isLocalOrigin = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      if (isLocalTarget && !isLocalOrigin) return "";
    } catch {
      return "";
    }
  }

  return configured;
}

const API_BASE = resolveApiBase();

type ApiErrorBody = {
  code?: string;
  message?: string;
  details?: unknown;
  request_id?: string | null;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  readonly requestId?: string | null;

  constructor(message: string, status: number, body: ApiErrorBody = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = body.code ?? "API_ERROR";
    this.details = body.details;
    this.requestId = body.request_id;
  }
}

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const prefix = `${name}=`;
  const row = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return row ? decodeURIComponent(row.slice(prefix.length)) : undefined;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  const method = (init?.method ?? "GET").toUpperCase();
  const isUnsafeMethod = ["POST", "PUT", "PATCH", "DELETE"].includes(method);
  const headers = new Headers(init?.headers);
  const hasFormBody = typeof FormData !== "undefined" && init?.body instanceof FormData;

  if (!hasFormBody && init?.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (isUnsafeMethod) {
    const csrfToken = readCookie("xq_csrf");
    if (csrfToken && !headers.has("X-CSRF-Token")) headers.set("X-CSRF-Token", csrfToken);
  }

  const controller = init?.signal ? null : new AbortController();
  let timedOut = false;
  const timeoutId = controller
    ? globalThis.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, DEFAULT_REQUEST_TIMEOUT_MS)
    : null;

  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      method,
      headers,
      credentials: "include",
      cache: "no-store",
      signal: init?.signal ?? controller?.signal,
    });
  } catch {
    if (timedOut) {
      throw new ApiError("پاسخ سرویس API بیش از حد طول کشید. لطفاً اتصال و وضعیت سرور را بررسی کنید.", 0, {
        code: "API_TIMEOUT",
      });
    }
    throw new ApiError("اتصال به API برقرار نشد. بررسی کنید سرویس بک‌اند اجرا باشد.", 0, { code: "API_UNREACHABLE" });
  } finally {
    if (timeoutId !== null) globalThis.clearTimeout(timeoutId);
  }

  if (!response.ok) {
    let body: ApiErrorBody = {};
    try {
      body = (await response.json()) as ApiErrorBody;
    } catch {
      // Keep a stable error contract if a proxy or server returns a non-JSON body.
    }
    throw new ApiError(body.message ?? `درخواست با کد ${response.status} ناموفق بود.`, response.status, body);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}
