import { beforeAll, describe, expect, it } from "vitest";
import { API, call, account, ORG_A, ORG_B, patientCookie, patientLogin, PASSWORDS, PATIENT_A_EMAIL, PATIENT_B_EMAIL, setCookies, staffCookie, staffLoginRaw } from "./helpers";

describe("backend is the real one", () => {
  it("is ready", async () => { const r = await call("GET", "/readyz"); expect(r.status).toBe(200); expect(r.body.status).toBe("ready"); });
});

describe("staff authentication", () => {
  let admin: string;
  beforeAll(async () => { admin = await staffCookie("adminA"); });

  it("login sets a Secure, HttpOnly, SameSite=Strict, Path=/ cookie and returns an empty body", async () => {
    const r = await staffLoginRaw("labA"); // fresh login (also caches nothing)
    expect(r.status).toBe(204); expect(r.text).toBe("");
    const c = setCookies(r).find((x) => x.startsWith("clinical_session="))!;
    expect(c).toMatch(/HttpOnly/i); expect(c).toMatch(/Secure/i); expect(c).toMatch(/SameSite=strict/i); expect(c).toMatch(/Path=\//i);
    expect(c).not.toMatch(/Max-Age|Expires|Domain/i);
  });
  it("GET /auth/me returns identity for the session's own org only", async () => {
    const r = await call("GET", "/auth/me", { cookie: admin });
    expect(r.status).toBe(200); expect(r.body).toEqual({ user_id: account("adminA").user_id, org_id: ORG_A });
  });
  it("wrong password, missing TOTP and unknown user are all the same 401", async () => {
    const a = await staffLoginRaw("auditorA", "wrong-password-xyz", false);
    const b = await staffLoginRaw("auditorA", undefined, false); // right password, no TOTP
    const c = await call("POST", "/auth/login", { body: { email: "nobody@org-a.geper.test", password: "whatever-long-enough" } });
    for (const r of [a, b, c]) { expect(r.status).toBe(401); expect(r.body).toEqual({ detail: "Authentication failed." }); }
  });
  it("no cookie → 401", async () => { expect((await call("GET", "/auth/me")).status).toBe(401); });
  it("a garbage session value → 401 (same body)", async () => {
    const r = await call("GET", "/auth/me", { cookie: "clinical_session=not-a-session" });
    expect(r.status).toBe(401); expect(r.body).toEqual({ detail: "Authentication failed." });
  });
});

describe("patient authentication and session separation", () => {
  let pA: string; let staff: string;
  beforeAll(async () => {
    const r = await patientLogin(PATIENT_A_EMAIL, ORG_A, PASSWORDS.patientA); expect(r.status).toBe(204); pA = patientCookie(r);
    staff = await staffCookie("ordererA");
  });
  it("patient cookie is Path=/portal, Secure, HttpOnly, SameSite=Strict", async () => {
    const r = await patientLogin(PATIENT_A_EMAIL, ORG_A, PASSWORDS.patientA);
    const c = setCookies(r).find((x) => x.startsWith("clinical_patient_session="))!;
    expect(c).toMatch(/Path=\/portal/i); expect(c).toMatch(/Secure/i); expect(c).toMatch(/HttpOnly/i); expect(c).toMatch(/SameSite=strict/i);
  });
  it("GET /portal/me returns only the patient's own record", async () => {
    const r = await call("GET", "/portal/me", { cookie: pA });
    expect(r.status).toBe(200); expect(Object.keys(r.body).sort()).toEqual(["dob", "name", "patient_id", "sex"]); expect(r.body.name).toBe("Asha Verma");
  });
  it("wrong password / wrong org / staff email are the same 401", async () => {
    const a = await patientLogin(PATIENT_A_EMAIL, ORG_A, "wrong-password-123");
    const b = await patientLogin(PATIENT_A_EMAIL, ORG_B, PASSWORDS.patientA);
    const c = await patientLogin("orderer@org-a.geper.test", ORG_A, account("ordererA").password);
    for (const r of [a, b, c]) { expect(r.status).toBe(401); expect(r.body).toEqual({ detail: "Authentication failed." }); }
  });
  it("a patient session is refused by every staff route (as a cookie and as a bearer)", async () => {
    const value = pA.split("=")[1];
    for (const p of ["/auth/me", "/clinic/patients", "/clinic/orders", "/lab/samples", "/admin/users"]) {
      expect((await call("GET", p, { cookie: `clinical_session=${value}` })).status).toBe(401);
      expect((await call("GET", p, { headers: { Authorization: `Bearer ${value}` } })).status).toBe(401);
    }
  });
  it("a staff session is refused by every portal route (same body as anonymous)", async () => {
    const value = staff.split("=")[1];
    for (const p of ["/portal/me", "/portal/me/tests", "/portal/me/reports", "/portal/me/trends"]) {
      const a = await call("GET", p, { cookie: `clinical_patient_session=${value}` });
      const b = await call("GET", p, { headers: { Authorization: `Bearer ${value}` } });
      const anon = await call("GET", p);
      expect(a.status).toBe(401); expect(b.status).toBe(401); expect(a.text).toBe(anon.text);
    }
  });
  it("portal routes accept no patient identifier: a patient_id query is ignored", async () => {
    const other = await call("GET", "/portal/me?patient_id=00000000-0000-0000-0000-000000000000", { cookie: pA });
    expect(other.body.name).toBe("Asha Verma");
  });
});

describe("origin / CSRF protection (state-changing requests)", () => {
  const body = { email: PATIENT_A_EMAIL, org_id: ORG_A, password: PASSWORDS.patientA };
  it("a foreign Origin is refused", async () => {
    const r = await call("POST", "/portal/login", { body, headers: { Origin: "http://evil.example" } });
    expect(r.status).toBe(403); expect(r.body).toEqual({ detail: "forbidden_origin" });
  });
  it("Origin: null and cross-site Sec-Fetch-Site are refused", async () => {
    expect((await call("POST", "/portal/login", { body, headers: { Origin: "null" } })).status).toBe(403);
    expect((await call("POST", "/portal/login", { body, headers: { "Sec-Fetch-Site": "cross-site" } })).status).toBe(403);
  });
  it("the dev UI origin and the API's own origin are accepted", async () => {
    for (const origin of [process.env.GEPER_UI_ORIGIN ?? "http://localhost:5173", API]) {
      const r = await call("POST", "/portal/login", { body, headers: { Origin: origin } });
      expect(r.status).toBe(204); await call("POST", "/portal/logout", { cookie: patientCookie(r) });
    }
  });
  it("GETs are never origin-refused", async () => { expect((await call("GET", "/readyz", { headers: { Origin: "http://evil.example" } })).status).toBe(200); });
});
