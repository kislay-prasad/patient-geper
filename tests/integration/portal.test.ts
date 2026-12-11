import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../../src/services/api-client";
import { auth } from "../../src/services/auth";
import { patient } from "../../src/services/patient";
import { privacy } from "../../src/services/privacy";
import { reports } from "../../src/services/reports";
import { getTests } from "../../src/services/tests";
import { buildTimeline, isStanding, isWithdrawn, reportStatus, testStatus, versionChain } from "../../src/utils/model";
import { viewStages } from "../../src/utils/stages";
import { installBrowserFetch, jar, lastResponse, seed } from "./backend";

const failure = (p: Promise<unknown>) => p.then(() => { throw new Error("expected a failure"); }, (e) => e as ApiError);
/** The backend allows a limited number of live sessions per patient, so the previous one is ended first. */
const signOut = async () => { if (jar.cookie) await auth.logout().catch(() => undefined); jar.cookie = ""; };
const signIn = async (email: string, password = seed.password, orgId?: string) => { await signOut(); return auth.login(email, password, orgId); };

beforeAll(installBrowserFetch);
afterAll(signOut);

describe("sign-in", () => {
  it("accepts email and password alone, in any case, with a hardened cookie", async () => {
    await expect(signIn("  ALEX@Example.test ")).resolves.toEqual({ kind: "signed_in" });
    const cookie = lastResponse!.headers.get("set-cookie")!.toLowerCase();
    for (const flag of ["httponly", "secure", "samesite=strict", "path=/portal"]) expect(cookie).toContain(flag);
    expect(await patient.getProfile()).toMatchObject({ name: "Alex Synthetic" });
  });

  it("gives one refusal for a wrong password and an unknown address", async () => {
    const wrong = await failure(signIn("alex@example.test", "not the password at all"));
    const unknown = await failure(signIn("nobody@example.test", "not the password at all"));
    expect([wrong.status, wrong.detail]).toEqual([401, unknown.detail]);
    expect(unknown.status).toBe(401);
  });

  it("never picks between two hospitals for the same address", async () => {
    const result = await signIn("sam@example.test");
    expect(result.kind).toBe("choose");
    expect(jar.cookie).toBe("");
    if (result.kind !== "choose") return;
    expect(result.organisations.map((o) => o.name).sort()).toEqual(["GEPER Lab", "Hawkins Hospital"]);
    await signIn("sam@example.test", seed.password, seed.organisations.south.org_id);
    expect((await patient.getProfile()).name).toBe("Sam Atsouth");
  });

  it("locks after repeated failures with the same refusal as before", async () => {
    for (let i = 0; i < 5; i++) await failure(signIn("lee@example.test", "wrong password value"));
    expect((await failure(signIn("lee@example.test"))).status).toBe(401);
  });

  it("ends the session on the server at logout", async () => {
    await signIn("blair@example.test");
    const old = jar.cookie;
    await auth.logout();
    jar.cookie = old;
    expect((await failure(patient.getProfile())).status).toBe(401);
  });
});

describe("the signed-in patient's records", () => {
  beforeEach(async () => { if (!jar.cookie) await signIn("alex@example.test"); });
  beforeAll(async () => { await signIn("alex@example.test"); });

  it("profile, account and consents match the contract", async () => {
    expect(Object.keys(await patient.getProfile()).sort()).toEqual(["dob", "name", "patient_id", "sex"]);
    expect(await patient.getAccount()).toMatchObject({ email: "alex@example.test", organisation_name: "GEPER Lab", organisation_phone: "+00 000 000 100" });
    const consents = await privacy.getConsents();
    expect(consents.some((c) => c.scope === "research" && c.status === "withdrawn")).toBe(true);
    for (const c of consents) expect(Object.keys(c).sort()).toEqual(["recorded_at", "scope", "status", "withdrawn_at"]);
  });

  it("tests carry six known stages, names and dates", async () => {
    const tests = await getTests();
    expect(tests).toHaveLength(6);
    for (const t of tests) {
      expect(t.details?.test_name).toBeTruthy();
      expect(viewStages(t).filter((s) => s.tone === "unknown")).toEqual([]);
    }
    const by = new Map(tests.map((t) => [t.order_id, testStatus(t).key]));
    expect(by.get(seed.alex.failed_order_id)).toBe("qc_failed");
    expect(by.get(seed.alex.cancelled_order_id)).toBe("cancelled");
    expect(by.get(seed.alex.received_order_id)).toBe("in_progress");
    expect(by.get(seed.alex.amended_order_id)).toBe("report_released");
  });

  it("shows only released reports, with the withdrawn one as a notice", async () => {
    const all = await reports.getAll();
    const ids = all.map((r) => r.report_id);
    expect(ids).not.toContain(seed.alex.unreleased_report_id);
    const withdrawn = all.find((r) => r.report_id === seed.alex.withdrawn_report_id)!;
    expect(isWithdrawn(withdrawn)).toBe(true);
    expect(Object.keys(withdrawn).sort()).toEqual(["notice", "released_at", "report_id", "status", "withdrawn_at"]);
    for (const r of all.filter(isStanding)) expect(Object.keys(r).sort()).toEqual(["is_retracted", "order_id", "released_at", "report_id"]);
    expect(isWithdrawn(await reports.getById(seed.alex.withdrawn_report_id))).toBe(true);
  });

  it("follows the amendment chain and builds a timeline from recorded events", async () => {
    const [tests, all, versions] = await Promise.all([getTests(), reports.getAll(), reports.getVersions()]);
    expect(versionChain(seed.alex.amendment_report_id, versions).map((v) => v.report_id)).toEqual([seed.alex.original_report_id, seed.alex.amendment_report_id]);
    const original = all.find((r) => r.report_id === seed.alex.original_report_id)!;
    expect(reportStatus(original, versions.find((v) => v.report_id === original.report_id)).key).toBe("superseded");
    const events = buildTimeline(tests, all, versions);
    expect(events.some((e) => e.title.startsWith("Amended report released"))).toBe(true);
    expect(events.every((e) => !Number.isNaN(Date.parse(e.at)))).toBe(true);
  });
});

describe("password", () => {
  it("applies the server's policy and ends the session after a change", async () => {
    await signIn("dana@example.test");
    const short = await failure(auth.changePassword(seed.password, "short"));
    expect(short.status).toBe(400);
    expect(short.detail).not.toContain(seed.password);
    expect((await failure(auth.changePassword("not the current password", "another-synthetic-passphrase-63"))).status).toBeGreaterThanOrEqual(400);
    await auth.changePassword(seed.password, "another-synthetic-passphrase-63");
    expect((await failure(patient.getProfile())).status).toBe(401);
    expect((await failure(signIn("dana@example.test"))).status).toBe(401);
    await signIn("dana@example.test", "another-synthetic-passphrase-63");
    // put it back, so the stack can be tested again. The server refuses a password under 12 characters, so a short
    // seed password cannot be restored: that stack must be rebuilt (stack.sh up) before this runs again.
    if (seed.password.length >= 12) await auth.changePassword("another-synthetic-passphrase-63", seed.password);
  });

  it("blocks everything until an assigned password is replaced", async () => {
    await signIn("casey@example.test", seed.temporary_password);
    for (const call of [patient.getProfile, patient.getAccount, getTests, reports.getAll, privacy.getConsents]) {
      expect((await failure(call())).passwordChangeRequired).toBe(true);
    }
    await auth.logout();
  });
});
