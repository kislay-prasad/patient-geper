// PATIENT PORTAL live-API suite. Real backend, real patient sessions, REAL report ids (seeded by scripts/dev-backend/seed_portal.py).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { API, call, DEV_DIR, ORG_A, ORG_B, PASSWORDS, PATIENT_A_EMAIL, PATIENT_B_EMAIL, SEED, patientCookie, patientLogin, setCookies, staffCookie } from "./helpers";

const fx = JSON.parse(readFileSync(join(DEV_DIR, "seed_portal.json"), "utf8"));
const R = fx.reports, O = fx.asha_orders;
const STAGES = ["order", "sample", "qc", "analysis", "review", "report"], STATES = ["not_started", "in_progress", "completed", "failed", "cancelled"];
let a: string, b: string;
beforeAll(async () => {
  a = patientCookie(await patientLogin(PATIENT_A_EMAIL, ORG_A, PASSWORDS.patientA));
  b = patientCookie(await patientLogin(PATIENT_B_EMAIL, ORG_B, PASSWORDS.patientB));
});
const FORBIDDEN_WORDS = ["interpretation", "content_hash", "approver", "retract_reason", "reason", "run_document", "variant", "s3", "bucket", "path", "password", "priority", "test_id", "sample_id", "replacement"];
const clean = (text: string) => { for (const w of FORBIDDEN_WORDS) expect(text.toLowerCase(), `leaks "${w}"`).not.toContain(w); };

describe("dashboard data: GET /portal/me, /tests, /reports, /trends", () => {
  it("/portal/me has exactly the four documented fields and no contact details", async () => {
    const r = await call("GET", "/portal/me", { cookie: a });
    expect(r.status).toBe(200); expect(Object.keys(r.body).sort()).toEqual(["dob", "name", "patient_id", "sex"]); expect(r.body.name).toBe("Asha Verma");
  });
  it("/portal/me/tests: 5 real orders, exact keys, only the six stages and five states, no status/priority/test name", async () => {
    const r = await call("GET", "/portal/me/tests", { cookie: a });
    expect(r.status).toBe(200); expect(r.body).toHaveLength(5);
    for (const o of r.body) {
      expect(Object.keys(o).sort()).toEqual(["cancelled_at", "created_at", "order_id", "placed_at", "stages"]);
      expect(o.stages.map((s: any) => s.stage)).toEqual(STAGES);
      for (const s of o.stages) expect(STATES).toContain(s.state);
    }
    clean(r.text);
  });
  it("stages reflect the real order lifecycle: failed QC, cancelled, in progress, reported", async () => {
    const by = Object.fromEntries((await call("GET", "/portal/me/tests", { cookie: a })).body.map((o: any) => [o.order_id, o]));
    const st = (id: string, k: string) => by[id].stages.find((s: any) => s.stage === k).state;
    expect(st(O.qc_failed, "qc")).toBe("failed"); expect(st(O.qc_failed, "report")).toBe("not_started");
    expect(st(O.cancelled, "order")).toBe("cancelled"); expect(by[O.cancelled].cancelled_at).toBeTruthy(); expect(by[O.cancelled].placed_at).toBeNull();
    expect(st(O.in_progress, "qc")).toBe("completed"); expect(st(O.in_progress, "analysis")).toBe("not_started");
    expect(st(O.amended, "report")).toBe("completed");
    // a withdrawn report is NOT counted as a complete report stage
    expect(st(O.withdrawn, "report")).toBe("not_started");
  });
  it("/portal/me/reports: standing items, a withdrawn notice item, and no internal field on either", async () => {
    const r = await call("GET", "/portal/me/reports", { cookie: a }); expect(r.status).toBe(200); expect(r.body).toHaveLength(3);
    const w = r.body.find((x: any) => x.status === "withdrawn");
    expect(Object.keys(w).sort()).toEqual(["notice", "released_at", "report_id", "status", "withdrawn_at"]); expect(w.report_id).toBe(R.A_withdrawn);
    for (const x of r.body.filter((y: any) => !y.status)) expect(Object.keys(x).sort()).toEqual(["is_retracted", "order_id", "released_at", "report_id"]);
    clean(r.text.replace(/"notice":"[^"]*"/, ""));
  });
  it("/portal/me/trends: the amendment edge is present in both directions and is the ONLY relationship data (no measurements)", async () => {
    const r = await call("GET", "/portal/me/trends", { cookie: a }); expect(r.status).toBe(200); expect(r.body).toHaveLength(2);
    const orig = r.body.find((p: any) => p.report_id === R.A_original_superseded), amend = r.body.find((p: any) => p.report_id === R.A_amendment);
    expect(orig.superseded_by_report_id).toBe(R.A_amendment); expect(amend.amends_report_id).toBe(R.A_original_superseded);
    for (const p of r.body) expect(Object.keys(p).sort()).toEqual(["amends_report_id", "is_retracted", "order_id", "released_at", "report_id", "superseded_by_report_id"].sort());
    expect(r.text).not.toMatch(/value|unit|reference_range|measurement|result/i);
    expect(r.body.find((p: any) => p.report_id === R.A_withdrawn)).toBeUndefined(); // withdrawn reports leave the trend
  });
  it("Patient B's data is entirely separate", async () => {
    const t = await call("GET", "/portal/me/tests", { cookie: b }); expect(t.body.some((o: any) => Object.values(O).includes(o.order_id))).toBe(false);
    const r = await call("GET", "/portal/me/reports", { cookie: b }); expect(r.body.map((x: any) => x.report_id)).toEqual([R.B_meera]);
  });
});

describe("report detail and invalid ids", () => {
  it("a standing report returns its four fields", async () => {
    const r = await call("GET", `/portal/me/reports/${R.A_amendment}`, { cookie: a }); expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ report_id: R.A_amendment, order_id: O.amended, is_retracted: false }); expect(Object.keys(r.body)).toHaveLength(4);
  });
  it("a withdrawn report is 410 with the fixed notice and nothing about the report", async () => {
    const r = await call("GET", `/portal/me/reports/${R.A_withdrawn}`, { cookie: a }); expect(r.status).toBe(410);
    expect(r.body.status).toBe("withdrawn"); expect(r.body.notice).toMatch(/no longer valid/); expect(r.body.order_id).toBeUndefined();
  });
  it("malformed, unknown and foreign report ids are refused identically and keep the session alive", async () => {
    const bad = await call("GET", "/portal/me/reports/not-a-uuid", { cookie: a });
    const unknown = await call("GET", "/portal/me/reports/00000000-0000-4000-8000-000000000000", { cookie: a });
    const foreign = await call("GET", `/portal/me/reports/${R.B_meera}`, { cookie: a }); // a REAL report, of another patient in another organisation
    expect(bad.status).toBeLessThan(500); expect(bad.status).not.toBe(200);
    expect([unknown.status, foreign.status]).toEqual([401, 401]); expect(foreign.text).toBe(unknown.text);
    expect((await call("GET", "/portal/me", { cookie: a })).status).toBe(200);
  });
  it("cross-patient denial is symmetric, and the owner can read the very id that was refused", async () => {
    expect((await call("GET", `/portal/me/reports/${R.B_meera}`, { cookie: b })).status).toBe(200);
    expect((await call("GET", `/portal/me/reports/${R.A_amendment}`, { cookie: b })).status).toBe(401);
    expect((await call("GET", `/portal/me/reports/${R.A_withdrawn}`, { cookie: b })).status).toBe(401); // not even the withdrawal notice
  });
  it("a patient session cannot use the STAFF report endpoints to bypass the portal", async () => {
    const v = a.split("=")[1];
    for (const p of [`/review/reports/${R.A_amendment}`, `/review/reports/${R.A_amendment}/signoff-state`, `/clinic/patients/${SEED.portal[0].patient_id}`]) {
      expect((await call("GET", p, { cookie: `clinical_session=${v}` })).status).toBe(401);
      expect((await call("GET", p, { headers: { Authorization: `Bearer ${v}` } })).status).toBe(401);
    }
  });
});

describe("backend capabilities that do NOT exist for patients (evidence for PATIENT_PORTAL_BACKEND_GAPS.md)", () => {
  const missing = ["/portal/me/consents", "/portal/me/consent", "/portal/me/notifications", "/portal/me/measurements", "/portal/me/results", "/portal/me/contact", "/portal/me/profile",
    `/portal/me/tests/${O.amended}`, `/portal/me/reports/${R.A_amendment}/download`, `/portal/me/reports/${R.A_amendment}/document`, `/portal/me/reports/${R.A_amendment}/file`, `/portal/me/reports/${R.A_amendment}/pdf`];
  for (const p of missing) it(`GET ${p.replace(/[0-9a-f-]{36}/g, "{id}")} is not served`, async () => {
    const r = await call("GET", p, { cookie: a }); expect([404, 405]).toContain(r.status);
  });
  it("the served portal API is exactly the eight documented routes (OpenAPI)", async () => {
    const spec = (await call("GET", "/openapi.json")).body; if (typeof spec !== "object") return; // docs disabled in production
    const routes = Object.entries(spec.paths).filter(([p]) => p.startsWith("/portal")).flatMap(([p, m]: any) => Object.keys(m).map((k) => `${k.toUpperCase()} ${p}`)).sort();
    expect(routes).toEqual(["GET /portal/me", "GET /portal/me/reports", "GET /portal/me/reports/{report_id}", "GET /portal/me/tests", "GET /portal/me/trends", "POST /portal/login", "POST /portal/logout", "POST /portal/password"]);
  });
});

describe("session lifecycle and protections", () => {
  it("logout kills exactly that session; the other patient's session is unaffected", async () => {
    const c = patientCookie(await patientLogin(PATIENT_A_EMAIL, ORG_A, PASSWORDS.patientA));
    expect((await call("POST", "/portal/logout", { cookie: c })).status).toBeLessThan(300);
    for (const p of ["/portal/me", "/portal/me/tests", "/portal/me/reports", "/portal/me/trends", `/portal/me/reports/${R.A_amendment}`]) expect((await call("GET", p, { cookie: c })).status).toBe(401);
    expect((await call("GET", "/portal/me", { cookie: b })).status).toBe(200);
  });
  it("expired/garbage/empty sessions and an unknown scheme give the same generic 401", async () => {
    const bodies = new Set<string>();
    for (const h of [{ cookie: "clinical_patient_session=garbage" }, { cookie: "clinical_patient_session=" }, { headers: { Authorization: "Bearer garbage" } }, {}]) {
      const r = await call("GET", "/portal/me", h as any); expect(r.status).toBe(401); bodies.add(r.text);
    }
    expect(bodies.size).toBe(1);
  });
  it("state-changing portal calls refuse a foreign Origin (CSRF), with or without a valid session", async () => {
    expect((await call("POST", "/portal/logout", { cookie: a, headers: { Origin: "http://evil.example" } })).status).toBe(403);
    expect((await call("POST", "/portal/password", { cookie: a, headers: { Origin: "http://evil.example" }, body: { current_password: "x", new_password: "y" } })).status).toBe(403);
    expect((await call("GET", "/portal/me", { cookie: a })).status).toBe(200); // the refused logout did not end the session
  });
  it("portal cookies are never set on a failed login, and a successful one sets only the scoped patient cookie", async () => {
    const bad = await patientLogin(PATIENT_A_EMAIL, ORG_A, "wrong-password-123"); expect(setCookies(bad)).toEqual([]);
    const good = await patientLogin(PATIENT_A_EMAIL, ORG_A, PASSWORDS.patientA); const cs = setCookies(good);
    expect(cs).toHaveLength(1); expect(cs[0]).toMatch(/^clinical_patient_session=/); expect(cs[0]).toMatch(/Path=\/portal/i);
  });
  it("wrong current password is rejected without ending the session; a weak new password is rejected with a rule message", async () => {
    const w = await call("POST", "/portal/password", { cookie: a, body: { current_password: "wrong-wrong-wrong-1", new_password: "Another-Long-Pass-2026!" } });
    expect([400, 401, 403]).toContain(w.status);
    const weak = await call("POST", "/portal/password", { cookie: a, body: { current_password: PASSWORDS.patientA, new_password: "short" } });
    expect([400, 422]).toContain(weak.status);
    expect((await call("GET", "/portal/me", { cookie: a })).status).toBe(200);
  });
});

// A THROWAWAY patient login (Rohan Iyer, org A) so a real password change can be tested without touching the shared fixtures.
describe("real password change on a throwaway login", () => {
  const rohan = SEED.data.A.patients["Rohan Iyer"]; const email = "rohan.iyer@patient.geper.test";
  const P1 = "Geper-Dev-Rohan-1-2026!", P2 = "Geper-Dev-Rohan-2-2026!";
  it("changing the password ends the session, the old password stops working, the new one works", async () => {
    const admin = await staffCookie("adminA");
    await call("POST", `/admin/patients/${rohan}/logins`, { cookie: admin, body: { email, password: P1 } }); // 409 if already enrolled by an earlier run
    let cur = P1; let l = await patientLogin(email, ORG_A, cur);
    if (l.status !== 204) { cur = P2; l = await patientLogin(email, ORG_A, cur); }
    if (l.status !== 204) { const id = (await call("GET", `/admin/patients/${rohan}/login`, { cookie: admin })).body?.patient_login_id; if (id) await call("POST", `/admin/patient-logins/${id}/password`, { cookie: admin, body: { password: P1 } }); cur = P1; l = await patientLogin(email, ORG_A, cur); }
    expect(l.status).toBe(204); const c = patientCookie(l);
    const next = cur === P1 ? P2 : P1;
    const ch = await call("POST", "/portal/password", { cookie: c, body: { current_password: cur, new_password: next } });
    expect([200, 204]).toContain(ch.status);
    expect((await call("GET", "/portal/me", { cookie: c })).status).toBe(401);
    expect((await patientLogin(email, ORG_A, cur)).status).toBe(401);
    const again = await patientLogin(email, ORG_A, next); expect(again.status).toBe(204);
    expect((await call("GET", "/portal/me", { cookie: patientCookie(again) })).body.name).toBe("Rohan Iyer");
  });
});

// ── final QA: error bodies must never carry database / filesystem / storage detail, whatever is thrown at the portal ──
describe("error bodies reveal nothing internal (real backend, hostile and malformed input)", () => {
  const LEAK = /psycopg|asyncpg|postgres|sqlstate|syntax error|traceback|File "|relation "|column "|constraint|\/home\/|\/usr\/|site-packages|s3:\/\/|amazonaws|AKIA[0-9A-Z]{8}|BEGIN (RSA|PRIVATE)|stack ?trace|uvicorn|starlette|fastapi|pydantic/i;
  const assertSafe = (r: { status: number; text: string }, what: string) => {
    expect(r.status, `${what}: server error`).toBeLessThan(500);
    expect(r.text, `${what}: leaks internals`).not.toMatch(LEAK);
  };
  const SQLISH = ["'; DROP TABLE patients; --", "' OR '1'='1", "%00", "../../etc/passwd", "𝕌𝕟𝕚𝕔𝕠𝕕𝕖", "x".repeat(5000)];
  it("report-id route with SQL-ish / traversal / huge path segments (valid session)", async () => {
    for (const s of SQLISH) { const r = await call("GET", `/portal/me/reports/${encodeURIComponent(s)}`, { cookie: a }); assertSafe(r, `report id ${s.slice(0, 20)}`); }
  });
  it("login route with malformed JSON, wrong types, null bytes and oversized fields", async () => {
    const raw = async (body: string, ct = "application/json") => { const res = await fetch(API + "/portal/login", { method: "POST", headers: { "Content-Type": ct }, body }); const text = await res.text(); return { status: res.status, text }; };
    assertSafe(await raw("{not json"), "malformed json");
    assertSafe(await raw("[]"), "array body");
    assertSafe(await raw("null"), "null body");
    assertSafe(await raw('{"org_id":1,"email":[],"password":{}}'), "wrong types");
    assertSafe(await raw(JSON.stringify({ org_id: ORG_A, email: "a\u0000b@x.test", password: "p" })), "null byte");
    assertSafe(await raw(JSON.stringify({ org_id: ORG_A, email: "e".repeat(5000) + "@x.test", password: "p".repeat(100000) })), "oversized");
    assertSafe(await raw(JSON.stringify({ org_id: "'; DROP TABLE x;--", email: "a@b.test", password: "p" })), "sql org id");
    assertSafe(await raw("user=a&pass=b", "application/x-www-form-urlencoded"), "form body");
  });
  it("password route with wrong types and an oversized new password (valid session): refused, no internals", async () => {
    for (const body of [{ current_password: 1, new_password: [] }, { current_password: "x" }, { current_password: "x", new_password: "y".repeat(100000) }, {}]) {
      const r = await call("POST", "/portal/password", { cookie: a, body }); assertSafe(r, "password " + JSON.stringify(body).slice(0, 30)); expect(r.status).not.toBe(204);
    }
    expect((await call("GET", "/portal/me", { cookie: a })).status).toBe(200); // the garbage attempts did not end or alter the session
  });
  it("wrong methods and unknown portal paths answer plainly", async () => {
    for (const [m, p] of [["DELETE", "/portal/me"], ["PUT", "/portal/me/tests"], ["POST", "/portal/me/reports"], ["GET", "/portal/me/../auth/me"], ["GET", "/portal/me/tests/extra"]] as const) assertSafe(await call(m, p, { cookie: a }), `${m} ${p}`);
  });
  it("login error is identical for unknown org, unknown email and wrong password (no enumeration)", async () => {
    const wrong = await call("POST", "/portal/login", { body: { org_id: ORG_A, email: PATIENT_A_EMAIL, password: "definitely-wrong-1" } });
    const unknownUser = await call("POST", "/portal/login", { body: { org_id: ORG_A, email: "nobody@patient.geper.test", password: "definitely-wrong-1" } });
    const unknownOrg = await call("POST", "/portal/login", { body: { org_id: "11111111-1111-4111-8111-111111111111", email: PATIENT_A_EMAIL, password: "definitely-wrong-1" } });
    for (const r of [wrong, unknownUser, unknownOrg]) expect(r.status).toBe(401);
    expect(wrong.text).toBe(unknownUser.text); expect(wrong.text).toBe(unknownOrg.text);
  });
  it("RECORDED (not asserted as passing): patient-data responses carry no Cache-Control / security headers (gap #14)", async () => {
    const r = await call("GET", "/portal/me/tests", { cookie: a });
    // This documents the present backend behaviour. If it ever starts sending `no-store`, update the docs and tighten this to an assertion.
    console.log("portal data headers:", JSON.stringify({ cacheControl: r.headers.get("cache-control"), xcto: r.headers.get("x-content-type-options"), csp: r.headers.get("content-security-policy") }));
    expect(r.status).toBe(200);
  });
});
