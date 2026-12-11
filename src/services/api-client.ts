// The one fetch wrapper. The session cookie (HttpOnly, Path=/portal) is attached by the browser; this code never reads,
// stores or copies a credential, never writes to web storage and never logs a request or response.

export class ApiError extends Error {
  constructor(
    public status: number,
    public detail: string,
    public body?: unknown,
  ) {
    super(detail);
    this.name = "ApiError";
  }
  get isUnauthorized() { return this.status === 401; }
  get passwordChangeRequired() { return this.status === 403 && this.detail === "password_change_required"; }
}

const sessionListeners = new Set<(reason: "expired" | "password_change_required") => void>();

/** Told when a signed-in request finds the session gone, or the account must replace its password. Returns an unsubscribe. */
export function onSessionEvent(fn: (reason: "expired" | "password_change_required") => void): () => void {
  sessionListeners.add(fn);
  return () => { sessionListeners.delete(fn); };
}

export interface RequestOptions {
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
  /** Sign-in style calls: a 401 means "not accepted", not "your session ended". */
  expectUnauthorized?: boolean;
  signal?: AbortSignal;
  /** For a slow call; everything else keeps TIMEOUT_MS. */
  timeoutMs?: number;
}

export const TIMEOUT_MS = 20_000;
export const RETRY_DELAY_MS = 300;

function describe(status: number, body: unknown): string {
  if (body && typeof body === "object" && "detail" in body) {
    const d = (body as { detail: unknown }).detail;
    if (typeof d === "string") return d;
  }
  return `Request failed (${status}).`;
}

async function send(path: string, init: RequestInit, signal?: AbortSignal, timeoutMs = TIMEOUT_MS): Promise<Response> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  const cancel = () => ac.abort();
  signal?.addEventListener("abort", cancel);
  try {
    return await fetch(path, { ...init, signal: ac.signal });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

export async function api<T = void>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? "GET";
  const init: RequestInit = {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: { Accept: "application/json", ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  };

  // Only safe requests are retried, once, on a network failure or gateway error.
  const attempts = method === "GET" ? 2 : 1;
  let res: Response | undefined;
  for (let i = 0; i < attempts; i++) {
    try {
      res = await send(path, init, opts.signal, opts.timeoutMs);
      if (i < attempts - 1 && [502, 503, 504].includes(res.status)) { await new Promise((r) => setTimeout(r, RETRY_DELAY_MS)); continue; }
      break;
    } catch (e) {
      if (opts.signal?.aborted) throw e;
      res = undefined;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    }
  }
  if (!res) throw new ApiError(0, "unreachable");
  if (res.status === 204) return undefined as T;

  let body: unknown;
  const text = await res.text();
  if (text) { try { body = JSON.parse(text); } catch { body = undefined; } }

  if (!res.ok && res.status !== 410) {
    const err = new ApiError(res.status, describe(res.status, body), body);
    if (!opts.expectUnauthorized) {
      if (err.isUnauthorized) sessionListeners.forEach((fn) => fn("expired"));
      else if (err.passwordChangeRequired) sessionListeners.forEach((fn) => fn("password_change_required"));
    }
    throw err;
  }
  if (body === undefined) throw new ApiError(res.status, "unreadable");
  return body as T;
}

/** A file (the report PDF). Errors are raised like `api`'s; a 410 is an error here, because there is no file. */
export async function apiFile(path: string, opts: { expectUnauthorized?: boolean } = {}): Promise<{ blob: Blob; name: string | null }> {
  let res: Response;
  try {
    res = await send(path, { method: "GET", credentials: "same-origin", cache: "no-store", headers: { Accept: "application/pdf" } });
  } catch {
    throw new ApiError(0, "unreachable");
  }
  if (!res.ok) {
    let body: unknown;
    try { body = await res.json(); } catch { body = undefined; }
    const err = new ApiError(res.status, describe(res.status, body), body);
    if (!opts.expectUnauthorized) {
      if (err.isUnauthorized) sessionListeners.forEach((fn) => fn("expired"));
      else if (err.passwordChangeRequired) sessionListeners.forEach((fn) => fn("password_change_required"));
    }
    throw err;
  }
  if (!res.headers.get("content-type")?.startsWith("application/pdf")) throw new ApiError(res.status, "unreadable");
  const name = /filename="([A-Za-z0-9._-]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? null;
  return { blob: await res.blob(), name };
}

/** Patient-friendly text. A server's own wording is never shown, except the password rules (see auth.changePassword). */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 0) return "We can't reach the service. Check your internet connection and try again.";
    if (e.status === 401) return "Your session has ended. Please sign in again.";
    if (e.status === 403) return "That action isn't allowed.";
    if (e.status === 404) return "We couldn't find that record.";
    if (e.detail === "too_many_bookings") return "This phone number already has the most upcoming appointments allowed. Use another number, or call your hospital.";
    if (e.status === 429) return "Too many attempts. Please wait a minute and try again.";
    if (e.status >= 500) return "The service is having a problem. Please try again shortly.";
  }
  return "Something went wrong. Please try again.";
}
