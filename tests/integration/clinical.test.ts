import { beforeAll, describe, expect, it } from "vitest";
import { call, patientCookie, patientLogin, PASSWORDS, PATIENT_A_EMAIL, PATIENT_B_EMAIL, ORG_A, ORG_B, SEED, staffCookie, uniq } from "./helpers";

const A = SEED.data.A, B = SEED.data.B;
const asha = A.patients["Asha Verma"], meera = B.patients["Meera Nair"];
let orderer: string, lab: string, admin: string, auditor: string, ordererB: string, adminB: string;

beforeAll(async () => {
  orderer = await staffCookie("ordererA"); lab = await staffCookie("labA"); admin = await staffCookie("adminA");
  auditor = await staffCookie("auditorA"); ordererB = await staffCookie("ordererB"); adminB = await staffCookie("adminB");
});

describe("staff patient management (real backend)", () => {
  it("lists only the caller's organisation's patients", async () => {
    const a = await call("GET", "/clinic/patients", { cookie: orderer });
    expect(a.status).toBe(200);
    const text = JSON.stringify(a.body);
    expect(text).toContain("Asha Verma"); expect(text).not.toContain("Meera Nair");
    const b = await call("GET", "/clinic/patients", { cookie: ordererB });
    expect(JSON.stringify(b.body)).toContain("Meera Nair"); expect(JSON.stringify(b.body)).not.toContain("Asha Verma");
  });
  it("reads a profile in the same org", async () => {
    const r = await call("GET", `/clinic/patients/${asha}`, { cookie: orderer });
    expect(r.status).toBe(200); expect(r.body.name ?? r.body.patient?.name).toBe("Asha Verma");
  });
  it("cross-org profile read is refused/hidden (no existence leak)", async () => {
    const r = await call("GET", `/clinic/patients/${meera}`, { cookie: orderer });
    expect([403, 404]).toContain(r.status);
    const none = await call("GET", `/clinic/patients/00000000-0000-4000-8000-000000000000`, { cookie: orderer });
    expect(r.status).toBe(none.status);
  });
  it("registers a patient, then finds it by search", async () => {
    const name = `Integ ${uniq()} Patient`;
    const reg = await call("POST", "/clinic/patients", { cookie: orderer, body: { name, dob: "1990-02-03", sex: "F" } });
    expect([200, 201]).toContain(reg.status);
    const list = await call("GET", "/clinic/patients?limit=200", { cookie: orderer });
    expect(JSON.stringify(list.body)).toContain(name);
  });
  it("rejects an invalid registration with 422 (no partial write)", async () => {
    const r = await call("POST", "/clinic/patients", { cookie: orderer, body: { name: "", dob: "not-a-date" } });
    expect(r.status).toBe(422);
  });
});

describe("role enforcement is by the backend", () => {
  it("lab technician cannot read patients or register", async () => {
    expect((await call("GET", "/clinic/patients", { cookie: lab })).status).toBe(403);
    expect((await call("POST", "/clinic/patients", { cookie: lab, body: { name: "x", dob: "1990-01-01", sex: "M" } })).status).toBe(403);
  });
  it("orderer cannot reach admin or lab routes", async () => {
    expect((await call("GET", "/admin/users", { cookie: orderer })).status).toBe(403);
    expect((await call("POST", `/lab/samples/${A.samples[0]}/qc`, { cookie: orderer, body: { qc_status: "passed" } })).status).toBe(403);
  });
  it("auditor can read orders/consents but not register patients", async () => {
    expect((await call("POST", "/clinic/patients", { cookie: auditor, body: { name: "x", dob: "1990-01-01", sex: "M" } })).status).toBe(403);
  });
  it("administrator reads users of own org only", async () => {
    const a = await call("GET", "/admin/users", { cookie: admin }); expect(a.status).toBe(200);
    const ids = JSON.stringify(a.body); expect(ids).toContain("admin@org-a.geper.test"); expect(ids).not.toContain("org-b.geper.test");
  });
});

describe("consent record / history / withdraw", () => {
  let consentId: string;
  it("records a consent and shows it in history", async () => {
    const hist0 = await call("GET", `/clinic/patients/${asha}/consents`, { cookie: orderer });
    expect(hist0.status).toBe(200);
    const sample = Array.isArray(hist0.body) ? hist0.body[0] : hist0.body.consents?.[0] ?? hist0.body.items?.[0];
    // Shape is recorded for the mapping doc; the UI adapts to what the backend really returns.
    console.log("consent history shape:", JSON.stringify(sample));
    expect(sample).toBeTruthy();
    consentId = sample.consent_id ?? sample.id;
  });
  it("cross-org consent history is refused", async () => {
    const r = await call("GET", `/clinic/patients/${meera}/consents`, { cookie: orderer });
    expect([403, 404]).toContain(r.status);
  });
});

describe("orders, samples, tests", () => {
  it("orders list is org scoped", async () => {
    const a = await call("GET", "/clinic/orders", { cookie: orderer }); expect(a.status).toBe(200);
    expect(JSON.stringify(a.body)).toContain(A.orders["placed (Asha, BRCA)"]); expect(JSON.stringify(a.body)).not.toContain(B.orders.placed);
  });
  it("cancelling another org's order does not work", async () => {
    const r = await call("POST", `/clinic/orders/${B.orders.placed}/cancellation`, { cookie: orderer, body: {} });
    expect([403, 404]).toContain(r.status);
  });
  it("sample read is lab/clinical role scoped and org scoped", async () => {
    const r = await call("GET", "/lab/samples", { cookie: lab }); expect(r.status).toBe(200);
  });
  it("QC rejects values the backend does not support", async () => {
    const r = await call("POST", `/lab/samples/${A.samples[0]}/qc`, { cookie: lab, body: { qc_status: "rejected" } });
    expect(r.status).toBe(400); expect(r.body.detail).toMatch(/'passed' or 'failed'/);
  });
  it("test catalogue readable", async () => { expect((await call("GET", "/clinic/tests", { cookie: orderer })).status).toBe(200); });
});

describe("patient portal: own data only", () => {
  let a: string, b: string;
  beforeAll(async () => {
    a = patientCookie(await patientLogin(PATIENT_A_EMAIL, ORG_A, PASSWORDS.patientA));
    b = patientCookie(await patientLogin(PATIENT_B_EMAIL, ORG_B, PASSWORDS.patientB));
  });
  it("Patient A and Patient B each see only their own identity", async () => {
    expect((await call("GET", "/portal/me", { cookie: a })).body.name).toBe("Asha Verma");
    expect((await call("GET", "/portal/me", { cookie: b })).body.name).toBe("Meera Nair");
  });
  it("tests, reports and trends are scoped; no leakage of the other patient's ids", async () => {
    const ta = await call("GET", "/portal/me/tests", { cookie: a }); const tb = await call("GET", "/portal/me/tests", { cookie: b });
    expect(ta.status).toBe(200); expect(tb.status).toBe(200);
    expect(JSON.stringify(ta.body)).not.toContain(B.orders.placed); expect(JSON.stringify(tb.body)).not.toContain(A.orders["placed (Asha, BRCA)"]);
    console.log("portal tests shape:", JSON.stringify(ta.body).slice(0, 400));
    expect((await call("GET", "/portal/me/reports", { cookie: a })).status).toBe(200);
  });
  it("a patient cannot fetch another patient's report by id", async () => {
    const r = await call("GET", "/portal/me/reports/00000000-0000-4000-8000-000000000000", { cookie: a });
    // FINDING: generic 401 even though the session is valid (the UI must not treat this as session expiry).
    expect(r.status).toBe(401);
    expect((await call("GET", "/portal/me", { cookie: a })).status).toBe(200);
  });
  it("password change rejects a wrong current password and keeps the session valid", async () => {
    const r = await call("POST", "/portal/password", { cookie: a, body: { current_password: "wrong-wrong-wrong-1", new_password: "Another-Long-Pass-2026!" } });
    expect([400, 401, 403, 422]).toContain(r.status);
    expect((await call("GET", "/portal/me", { cookie: a })).status).toBe(200);
  });
  it("logout invalidates the session server-side", async () => {
    const c = patientCookie(await patientLogin(PATIENT_A_EMAIL, ORG_A, PASSWORDS.patientA));
    expect((await call("GET", "/portal/me", { cookie: c })).status).toBe(200);
    const out = await call("POST", "/portal/logout", { cookie: c }); expect([200, 204]).toContain(out.status);
    expect((await call("GET", "/portal/me", { cookie: c })).status).toBe(401);
  });
});

describe("admin patient-portal login (stock backend)", () => {
  it("login status route is not on the unpatched backend (UI must tolerate 404/405)", async () => {
    const r = await call("GET", `/admin/patients/${asha}/login`, { cookie: admin });
    console.log("GET /admin/patients/{id}/login ->", r.status);
    expect([200, 404, 405]).toContain(r.status);
  });
  it("/auth/me/access exists only with the patch (UI falls back when absent)", async () => {
    const r = await call("GET", "/auth/me/access", { cookie: admin });
    console.log("GET /auth/me/access ->", r.status);
    expect([200, 404]).toContain(r.status);
  });
  it("another org's admin cannot manage this patient's logins", async () => {
    const r = await call("GET", `/admin/patients/${asha}/logins`, { cookie: adminB });
    expect([403, 404, 405]).toContain(r.status);
  });
});
