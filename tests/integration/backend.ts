// Runs the application's real service modules against a real GEPER backend (the disposable dev stack), keeping the
// session cookie the way a browser would. Start it first: scripts/dev-backend/stack.sh up
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const BASE = process.env.GEPER_API_URL ?? "http://127.0.0.1:8765";
// GEPER_SEED_FILE: another stack's description, so that a second stack can be tested without touching the first
export const seed = JSON.parse(readFileSync(process.env.GEPER_SEED_FILE ?? join(__dirname, "../../.dev-stack/seed.json"), "utf8"));

const real = globalThis.fetch;
export const jar = { cookie: "" };
export let lastResponse: Response | undefined;

export async function raw(path: string, init: RequestInit = {}, cookie = jar.cookie): Promise<Response> {
  const headers = new Headers(init.headers);
  if (cookie) headers.set("Cookie", cookie);
  return real(BASE + path, { ...init, headers });
}

export function installBrowserFetch() {
  globalThis.fetch = (async (path: string, init: RequestInit = {}) => {
    const res = await raw(path, init);
    for (const line of res.headers.getSetCookie()) {
      const pair = line.split(";")[0];
      jar.cookie = /max-age=0|expires=Thu, 01 Jan 1970/i.test(line) || pair.endsWith('=""') ? "" : pair;
    }
    lastResponse = res.clone();
    return res;
  }) as typeof fetch;
}

export const post = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});

/** A session cookie obtained directly, for acting as a second person. */
export async function cookieFor(email: string, orgId?: string, password: string = seed.password): Promise<string> {
  const res = await raw("/portal/login", post({ email, password, ...(orgId ? { org_id: orgId } : {}) }), "");
  if (res.status !== 204) throw new Error(`sign-in for a synthetic account failed: ${res.status}`);
  return res.headers.getSetCookie()[0].split(";")[0];
}
