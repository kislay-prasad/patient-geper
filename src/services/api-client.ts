// One thin fetch wrapper. Staff and patient sessions are separate cookies the
// BROWSER attaches by path (staff: Path=/, patient: Path=/portal); this client
// never reads, stores or copies a session credential.

export type Realm = "staff" | "patient";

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
  get isForbidden() { return this.status === 403; }
  get isNotFound() { return this.status === 404; }
  get isConflict() { return this.status === 409; }
  get isValidation() { return this.status === 422 || this.status === 400; }
  get isServer() { return this.status >= 500; }
  /** AUTH-14: the account must replace its password before anything else. */
  get passwordChangeRequired() { return this.status === 403 && this.detail === "password_change_required"; }
}

export function realmOf(path: string): Realm {
  return path === "/portal" || path.startsWith("/portal/") ? "patient" : "staff";
}

type Listener = () => void;
const unauthorizedListeners: Record<Realm, Set<Listener>> = { staff: new Set(), patient: new Set() };

/** Subscribe to "session is gone" for ONE realm only. Returns an unsubscribe. */
export function onUnauthorized(realm: Realm, fn: Listener): () => void {
  unauthorizedListeners[realm].add(fn);
  return () => { unauthorizedListeners[realm].delete(fn); };
}

export interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Login-style calls: a 401 means "wrong credentials", not "session expired". */
  expectUnauthorized?: boolean;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: RequestOptions["query"]): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

function describe(status: number, body: unknown): string {
  if (body && typeof body === "object" && "detail" in body) {
    const d = (body as { detail: unknown }).detail;
    if (typeof d === "string") return d;
    if (Array.isArray(d)) return "The request was not valid.";
  }
  return `Request failed (${status}).`;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function api<T = void>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? "GET";
  const url = buildUrl(path, opts.query);
  const init: RequestInit = {
    method,
    credentials: "same-origin",
    signal: opts.signal,
    headers: {
      Accept: "application/json",
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  };

  // Retry ONLY safe requests, once, on a network failure or gateway error.
  const attempts = method === "GET" ? 2 : 1;
  let res: Response | undefined;
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      res = await fetch(url, init);
      if (method === "GET" && [502, 503, 504].includes(res.status) && i < attempts - 1) { await sleep(300); continue; }
      break;
    } catch (e) {
      if ((e as Error)?.name === "AbortError") throw e;
      lastErr = e;
      if (i < attempts - 1) await sleep(300);
    }
  }
  if (!res) throw new ApiError(0, "The service is unreachable. Check your connection and try again.", lastErr);

  if (res.status === 204) return undefined as T;

  let body: unknown;
  const text = await res.text();
  if (text) { try { body = JSON.parse(text); } catch { body = undefined; } }

  if (!res.ok) {
    const err = new ApiError(res.status, describe(res.status, body), body);
    if (res.status === 401 && !opts.expectUnauthorized) unauthorizedListeners[realmOf(path)].forEach((fn) => fn());
    throw err;
  }
  return body as T;
}

/** Human-readable message for any thrown value. */
export function errorMessage(e: unknown, fallbackForbidden = "You do not have permission to do this."): string {
  if (e instanceof ApiError) {
    if (e.status === 0) return e.detail;
    if (e.isForbidden && !e.passwordChangeRequired) return fallbackForbidden;
    if (e.isUnauthorized) return "Your session has ended. Please sign in again.";
    if (e.isNotFound) return "That record could not be found.";
    if (e.status === 429) return "Too many attempts. Please wait a moment and try again.";
    if (e.isServer) return "The service had a problem. Please try again shortly.";
    return e.detail;
  }
  return "Something went wrong. Please try again.";
}
