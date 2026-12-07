// Integration helpers: talk to a REAL running GEPER backend. No mocks.
// Requires the dev backend (scripts/dev-backend) — see docs/TESTING_AND_ACCEPTANCE.md.
import { createHmac } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const API = process.env.GEPER_API_URL ?? "http://localhost:8000";
export const DEV_DIR = process.env.GEPER_DEV_DIR ?? "/home/user/geper-dev";
export const SEED = JSON.parse(readFileSync(join(DEV_DIR, "seed.json"), "utf8"));
const CACHE = join(process.cwd(), "tests/integration/.session-cache.json");

export interface Res<T = any> { status: number; body: T; text: string; headers: Headers; }

export async function call<T = any>(method: string, path: string, opts: { cookie?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Res<T>> {
  const res = await fetch(API + path, {
    method,
    headers: { Accept: "application/json", ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(opts.cookie ? { Cookie: opts.cookie } : {}), ...opts.headers },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    redirect: "manual",
  });
  const text = await res.text();
  let body: any = text; try { body = text ? JSON.parse(text) : undefined; } catch { /* keep text */ }
  return { status: res.status, body, text, headers: res.headers };
}

function cookieFrom(res: Res, name: string): string | undefined {
  const all = (res.headers as any).getSetCookie?.() as string[] | undefined;
  const line = (all ?? []).find((c) => c.startsWith(name + "="));
  return line?.split(";")[0];
}

// ── TOTP (RFC 6238, SHA1, 30s, 6 digits) ──
function b32(s: string) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = ""; for (const c of s.replace(/=+$/, "").toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, "0");
  const out: number[] = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out);
}
export function totp(secret: string, step = Math.floor(Date.now() / 30000)): string {
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", b32(secret)).update(buf).digest(); const o = h[19] & 0xf;
  return String(((h[o] & 0x7f) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1_000_000).padStart(6, "0");
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type Who = "adminA" | "ordererA" | "labA" | "interpreterA" | "approverA" | "auditorA" | "adminB" | "ordererB";
const EMAIL: Record<Who, string> = {
  adminA: "admin@org-a.geper.test", ordererA: "orderer@org-a.geper.test", labA: "lab@org-a.geper.test", interpreterA: "interpreter@org-a.geper.test",
  approverA: "approver@org-a.geper.test", auditorA: "auditor@org-a.geper.test", adminB: "admin@org-b.geper.test", ordererB: "orderer@org-b.geper.test",
};
export const account = (w: Who) => SEED.accounts.find((a: any) => a.email === EMAIL[w]);
export const ORG_A: string = SEED.orgs.A.org_id; export const ORG_B: string = SEED.orgs.B.org_id;

/** A TOTP login. The backend's replay guard allows each code once, so retry across 30s steps. */
export async function staffLoginRaw(w: Who, password?: string, withTotp = true): Promise<Res> {
  const acct = account(w); const secret = JSON.parse(readFileSync(join(DEV_DIR, "totp", EMAIL[w] + ".json"), "utf8")).secret;
  let last: Res | undefined;
  for (let i = 0; i < 4; i++) {
    last = await call("POST", "/auth/login", { body: { email: acct.email, password: password ?? acct.password, ...(withTotp ? { totp_code: totp(secret, Math.floor(Date.now() / 30000) + i - 0) } : {}) } });
    if (last.status !== 401 || !withTotp || password) return last;
    await sleep(31000);
  }
  return last!;
}

type Cache = Record<string, string>;
const readCache = (): Cache => (existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : {});

/** Session cookie for a role: reused from a local cache while still valid (avoids TOTP replay waits across runs). */
export async function staffCookie(w: Who): Promise<string> {
  const cache = readCache();
  if (cache[w]) { const me = await call("GET", "/auth/me", { cookie: cache[w] }); if (me.status === 200) return cache[w]; }
  const r = await staffLoginRaw(w);
  if (r.status !== 204) throw new Error(`login ${w} failed: ${r.status} ${r.text}`);
  const c = cookieFrom(r, "clinical_session")!;
  writeFileSync(CACHE, JSON.stringify({ ...readCache(), [w]: c }));
  return c;
}

// The backend caps live sessions per patient login (and hides the refusal behind the generic 401), so every
// session a test opens is closed again in `closePatientSessions()` (called from the setup file's afterAll).
const openPatientSessions: string[] = [];
export async function patientLogin(email: string, org_id: string, password: string): Promise<Res> {
  const r = await call("POST", "/portal/login", { body: { email, org_id, password } });
  if (r.status === 204) openPatientSessions.push(patientCookie(r));
  return r;
}
export async function closePatientSessions() {
  while (openPatientSessions.length) await call("POST", "/portal/logout", { cookie: openPatientSessions.pop()! });
}
export const patientCookie = (r: Res) => cookieFrom(r, "clinical_patient_session")!;
export const setCookies = (r: Res) => ((r.headers as any).getSetCookie?.() as string[] | undefined) ?? [];

export const PASSWORDS = { patientA: "Geper-Dev-Patient-A-2026!", patientB: "Geper-Dev-Patient-B-2026!" };
export const PATIENT_A_EMAIL = "asha.verma@patient.geper.test"; export const PATIENT_B_EMAIL = "meera.nair@patient.geper.test";
export const uniq = () => Math.random().toString(36).slice(2, 8);
