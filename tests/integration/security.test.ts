import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cookieFor, post, raw, seed } from "./backend";

const PATHS = ["/portal/me", "/portal/me/account", "/portal/me/tests", "/portal/me/test-details", "/portal/me/reports", "/portal/me/trends", "/portal/me/consents"];
let alex = "";
let blair = "";
let south = "";

beforeAll(async () => {
  alex = await cookieFor("alex@example.test");
  blair = await cookieFor("blair@example.test");
  south = await cookieFor("sam@example.test", seed.organisations.south.org_id);
});

afterAll(async () => { for (const cookie of [alex, blair, south]) await raw("/portal/logout", { method: "POST" }, cookie); });

const alexReports = () => [seed.alex.original_report_id, seed.alex.amendment_report_id, seed.alex.withdrawn_report_id];

describe("unauthenticated and invalid sessions", () => {
  it.each(PATHS)("refuses %s, and says not to store the answer", async (path) => {
    for (const cookie of ["", "clinical_patient_session=forged-value", "clinical_session=" + alex.split("=")[1]]) {
      const res = await raw(path, {}, cookie);
      expect(res.status).toBe(401);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });
});

describe("isolation", () => {
  it.each([["another patient of the same hospital", () => blair], ["a patient of another hospital", () => south]])("%s cannot open Alex's reports", async (_who, cookie) => {
    const invented = await raw("/portal/me/reports/00000000-0000-4000-8000-000000000000", {}, cookie());
    const inventedBody = await invented.text();
    for (const id of alexReports()) {
      const res = await raw(`/portal/me/reports/${id}`, {}, cookie());
      // the same answer as for an id that does not exist
      expect([res.status, await res.text()]).toEqual([invented.status, inventedBody]);
    }
    for (const path of PATHS) {
      const text = await (await raw(path, {}, cookie())).text();
      for (const secret of ["Alex Synthetic", "alex@example.test", ...alexReports(), seed.alex.received_order_id]) expect(text).not.toContain(secret);
    }
  });

  it("ignores any identifier the client supplies", async () => {
    for (const path of PATHS) {
      const plain = await (await raw(path, {}, blair)).text();
      const forged = await raw(`${path}?patient_id=${seed.alex.amended_order_id}&org_id=${seed.organisations.south.org_id}`, { headers: { "X-Patient-Id": "x", "X-Org-Id": seed.organisations.south.org_id } }, blair);
      expect(await forged.text()).toBe(plain);
    }
  });

  it("downloads an approved patient report PDF for its own patient only", async () => {
    const own = await raw(`/portal/me/reports/${seed.alex.amendment_report_id}/document`, {}, alex);
    expect(own.status).toBe(200);
    expect(own.headers.get("content-type")).toBe("application/pdf");
    expect(own.headers.get("content-disposition")).toMatch(/^attachment; filename="genetic-report-\d{4}-\d{2}-\d{2}\.pdf"$/);
    expect(own.headers.get("cache-control")).toBe("no-store");
    expect(Buffer.from(await own.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
    // released, with a signed clinical report, but no approved patient report: the clinical PDF is not offered instead
    const unapproved = await raw(`/portal/me/reports/${seed.alex.original_report_id}/document`, {}, alex);
    expect(unapproved.status).toBe(404);
    expect(await unapproved.json()).toEqual({ detail: "report_document_not_available" });
    for (const cookie of ["", blair, south]) {
      for (const id of [seed.alex.original_report_id, seed.alex.amendment_report_id, seed.alex.withdrawn_report_id]) {
        expect((await raw(`/portal/me/reports/${id}/document`, {}, cookie)).status).toBe(401);
      }
    }
    expect((await raw(`/portal/me/reports/${seed.alex.unreleased_report_id}/document`, {}, alex)).status).toBe(401);
    const withdrawn = await raw(`/portal/me/reports/${seed.alex.withdrawn_report_id}/document`, {}, alex);
    expect(withdrawn.status).toBe(410);
    expect(await withdrawn.text()).not.toContain("%PDF");
  });

  it("does not open an unreleased report even to its own patient", async () => {
    const res = await raw(`/portal/me/reports/${seed.alex.unreleased_report_id}`, {}, alex);
    expect(res.status).toBe(401);
  });

  it("will not sign a patient into a hospital where they have no account", async () => {
    const res = await raw("/portal/login", post({ email: "alex@example.test", password: seed.password, org_id: seed.organisations.south.org_id }), "");
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("serves a patient no staff route and no staff artefact", async () => {
    for (const path of ["/patients", "/orders", "/reports", "/admin/users", `/reports/${seed.alex.amendment_report_id}/final-report`, `/reports/${seed.alex.amendment_report_id}/artifacts`]) {
      const res = await raw(path, {}, alex);
      expect([401, 403, 404, 405]).toContain(res.status);
      expect(await res.text()).not.toContain("Synthetic");
    }
    for (const suffix of ["/pdf", "/download", "/final-report", "/document/short-pdf"]) {
      expect((await raw(`/portal/me/reports/${seed.alex.amendment_report_id}${suffix}`, {}, alex)).status).toBe(404);
    }
  });
});

describe("requests and answers", () => {
  it("refuses a state change from another origin", async () => {
    for (const path of ["/portal/logout", "/portal/password", "/portal/login"]) {
      const res = await raw(path, post({}, { Origin: "https://attacker.example" }), alex);
      expect(res.status).toBe(403);
    }
    expect((await raw("/portal/me", {}, alex)).status).toBe(200);
  });

  it("forbids caching and cross-origin reads of private answers", async () => {
    for (const path of PATHS) {
      const res = await raw(path, {}, alex);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("access-control-allow-origin")).toBeNull();
    }
  });

  it("echoes nothing back from a malformed request and shows no stack trace", async () => {
    const bad = [
      await raw("/portal/login", post({ password: "do-not-echo-this-value" }), ""),
      await raw("/portal/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"password":"do-not-echo-this-value"' }, ""),
      await raw("/portal/password", post({ current_password: "do-not-echo-this-value" }), alex),
      await raw("/portal/me/reports/not-a-uuid", {}, alex),
    ];
    for (const res of bad) {
      const text = await res.text();
      expect(res.status).toBeLessThan(500);
      expect(text).not.toMatch(/do-not-echo|Traceback|psycopg|File "/);
    }
  });
});
