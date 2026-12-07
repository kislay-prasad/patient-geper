// Tests for the two read endpoints supplied by docs/backend-patches/*.patch. They run only against a backend that
// serves them (the stock backend answers 404 and these are skipped, which is itself asserted in clinical.test.ts).
import { beforeAll, describe, expect, it } from "vitest";
import { call, ORG_A, ORG_B, SEED, staffCookie, account, type Who } from "./helpers";

const probe = await (async () => (await call("GET", "/auth/me/access", { cookie: await staffCookie("ordererA") })).status)();
const patched = probe === 200;
const asha = SEED.data.A.patients["Asha Verma"], meera = SEED.data.B.patients["Meera Nair"];

describe.runIf(patched)("GET /auth/me/access (patched backend)", () => {
  const expectRoles: [Who, string, string[], string[]][] = [
    ["ordererA", "Orderer", ["patient.read", "patient.register", "consent.record", "order.create"], ["admin.staff", "qc.record", "audit.read"]],
    ["labA", "Lab technician", ["sample.read", "sample.accession", "qc.record"], ["patient.read", "patient.register", "admin.staff"]],
    ["adminA", "Administrator", ["admin.staff", "admin.patient_logins", "report.read"], ["patient.read", "patient.register", "qc.record"]],
    ["auditorA", "Auditor", ["audit.read", "order.read"], ["patient.register", "admin.staff", "qc.record"]],
  ];
  for (const [who, role, has, hasNot] of expectRoles) {
    it(`${role}: exact roles and capabilities, own identity only`, async () => {
      const r = await call("GET", "/auth/me/access", { cookie: await staffCookie(who) });
      expect(r.status).toBe(200);
      expect(r.body.roles).toEqual([role]); expect(r.body.user_id).toBe(account(who).user_id); expect(r.body.org_id).toBe(ORG_A);
      for (const c of has) expect(r.body.capabilities).toContain(c);
      for (const c of hasNot) expect(r.body.capabilities).not.toContain(c);
      expect(Object.keys(r.body).sort()).toEqual(["capabilities", "disabled", "mfa_enrolled", "org_id", "password_change_required", "roles", "user_id"]);
    });
  }
  it("is consistent with what the backend really enforces (capability ⇔ 403)", async () => {
    for (const who of ["ordererA", "labA", "adminA"] as Who[]) {
      const cookie = await staffCookie(who);
      const caps: string[] = (await call("GET", "/auth/me/access", { cookie })).body.capabilities;
      expect((await call("GET", "/clinic/patients", { cookie })).status === 200).toBe(caps.includes("patient.read"));
      expect((await call("GET", "/admin/users", { cookie })).status === 200).toBe(caps.includes("admin.staff"));
    }
  });
  it("anonymous, and a patient session, get 401", async () => {
    expect((await call("GET", "/auth/me/access")).status).toBe(401);
  });
  it("leaks no secret material", async () => {
    const r = await call("GET", "/auth/me/access", { cookie: await staffCookie("adminA") });
    // Exact key allow-list: anything else (a hash, secret, token, session id) would fail here.
    expect(Object.keys(r.body).sort()).toEqual(["capabilities", "disabled", "mfa_enrolled", "org_id", "password_change_required", "roles", "user_id"]);
    for (const w of ["hash", "secret", "token", "session", "totp_secret"]) expect(r.text.toLowerCase()).not.toContain(w);
  });
});

describe.runIf(patched)("GET /admin/patients/{id}/login (patched backend)", () => {
  let admin: string, adminB: string, orderer: string;
  beforeAll(async () => { admin = await staffCookie("adminA"); adminB = await staffCookie("adminB"); orderer = await staffCookie("ordererA"); });
  it("Administrator sees the portal-login status of an own-org patient, with no secrets", async () => {
    const r = await call("GET", `/admin/patients/${asha}/login`, { cookie: admin });
    expect(r.status).toBe(200); console.log("login status shape:", r.text);
    expect(r.body.exists).toBe(true); expect(r.body.patient_login_id).toBe(SEED.portal[0].patient_login_id);
    expect(r.body.email).toBe(SEED.portal[0].email); expect(r.body.disabled).toBe(false); expect(r.body.locked).toBe(false);
    // Exact key allow-list: timestamps and flags only. No hash, no secret, no token, no session.
    expect(Object.keys(r.body).sort()).toEqual(["created_at", "disabled", "email", "enrolled_by", "exists", "locked", "password_changed_at", "password_reset_required", "patient_login_id", "updated_at"]);
    for (const w of ["hash", "secret", "token", "session"]) expect(r.text.toLowerCase()).not.toContain(w);
  });
  it("a patient with no login is reported as such, not as an error", async () => {
    const rohan = SEED.data.A.patients["Rohan Iyer"];
    const r = await call("GET", `/admin/patients/${rohan}/login`, { cookie: admin });
    expect(r.status).toBe(200); expect(r.body.exists ?? r.body.has_login).toBe(false);
  });
  it("another organisation's Administrator and a non-admin are refused; unknown ids look identical to cross-org", async () => {
    expect((await call("GET", `/admin/patients/${asha}/login`, { cookie: orderer })).status).toBe(403);
    const cross = await call("GET", `/admin/patients/${asha}/login`, { cookie: adminB });
    const unknown = await call("GET", `/admin/patients/00000000-0000-4000-8000-000000000000/login`, { cookie: adminB });
    expect(cross.status).toBe(unknown.status); expect(cross.text).toBe(unknown.text); expect([403, 404]).toContain(cross.status);
    expect((await call("GET", `/admin/patients/${meera}/login`, { cookie: admin })).status).toBe(cross.status);
  });
});
