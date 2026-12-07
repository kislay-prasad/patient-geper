import { describe, expect, it, vi } from "vitest";
import { api, ApiError, errorMessage, onSessionEvent, TIMEOUT_MS } from "../../src/services/api-client";
import { auth } from "../../src/services/auth";
import { reports } from "../../src/services/reports";
import { getTests } from "../../src/services/tests";
import { calls, detail, order, patient, REPORT_1, report1, serve } from "./fixtures";

const caught = async (p: Promise<unknown>) => p.then(() => { throw new Error("expected a failure"); }, (e) => e as ApiError);

describe("api client", () => {
  it("sends the cookie same-origin, never caches and sets no credential header", async () => {
    const fn = serve({ "GET /portal/me": { body: patient } });
    await api("/portal/me");
    const init = fn.mock.calls[0][1]!;
    expect(init.credentials).toBe("same-origin");
    expect(init.cache).toBe("no-store");
    expect(Object.keys(init.headers as object)).toEqual(["Accept"]);
  });

  it("retries a safe request once and then reports the service unreachable", async () => {
    const fn = serve({ "GET /portal/me": { network: true } });
    const e = await caught(api("/portal/me"));
    expect(e.status).toBe(0);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(errorMessage(e)).toMatch(/can't reach/);
  });

  it("never retries a state-changing request", async () => {
    const fn = serve({ "POST /portal/password": { status: 503 } });
    await caught(auth.changePassword("a", "b"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("gives up on a request that does not answer", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn((_u: string, init: RequestInit) => new Promise((_r, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted"))))));
    const done = caught(api("/portal/me"));
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS * 2 + 1000);
    expect((await done).status).toBe(0);
  });

  it("announces an expired session and a required password change, but not on sign-in", async () => {
    const seen: string[] = [];
    const off = onSessionEvent((r) => seen.push(r));
    serve({
      "GET /portal/me": { status: 401, body: { detail: "Authentication required." } },
      "GET /portal/me/tests": { status: 403, body: { detail: "password_change_required" } },
      "POST /portal/login": { status: 401, body: { detail: "Authentication failed." } },
    });
    await caught(api("/portal/me"));
    await caught(api("/portal/me/tests"));
    await caught(auth.login("a@example.test", "pw"));
    off();
    expect(seen).toEqual(["expired", "password_change_required"]);
  });

  it("returns a withdrawal notice sent with 410 as content", async () => {
    serve({ "GET /portal/me/reports/x": { status: 410, body: { status: "withdrawn", notice: "n" } } });
    await expect(api("/portal/me/reports/x")).resolves.toMatchObject({ status: "withdrawn" });
  });

  it("never shows a server's own wording or a stack trace", () => {
    for (const status of [400, 401, 403, 404, 409, 422, 429, 500, 502]) {
      expect(errorMessage(new ApiError(status, "Traceback: secret internal detail"))).not.toMatch(/Traceback|secret/);
    }
    expect(errorMessage(new Error("boom"))).toBe("Something went wrong. Please try again.");
  });
});

describe("services", () => {
  it("offers the hospital choice the server returns and sends the chosen one back", async () => {
    const organisations = [{ org_id: "o1", name: "A" }, { org_id: "o2", name: "B" }];
    const fn = serve({ "POST /portal/login": { status: 409, body: { detail: "organisation_choice_required", organisations } } });
    await expect(auth.login(" A@Example.test ", "pw")).resolves.toEqual({ kind: "choose", organisations });
    expect(JSON.parse(fn.mock.calls[0][1]!.body as string)).toEqual({ email: "A@Example.test", password: "pw" });
    await auth.login("a@example.test", "pw", "o2");
    expect(JSON.parse(fn.mock.calls[1][1]!.body as string)).toEqual({ email: "a@example.test", password: "pw", org_id: "o2" });
  });

  it("joins details to tests without sending any identifier", async () => {
    const other = { ...order, order_id: "other" };
    const fn = serve({ "GET /portal/me/tests": { body: [order, other] }, "GET /portal/me/test-details": { body: [detail] } });
    const tests = await getTests();
    expect(tests[0].details?.test_name).toBe("Synthetic Panel");
    expect(tests[1].details).toBeNull();
    expect(calls(fn).sort()).toEqual(["GET /portal/me/test-details", "GET /portal/me/tests"]);
  });

  it("treats a 401 for one report on a good session as 'not available', not as signed out", async () => {
    const seen: string[] = [];
    const off = onSessionEvent((r) => seen.push(r));
    serve({ [`GET /portal/me/reports/${REPORT_1}`]: { status: 401 }, "GET /portal/me": { body: patient } });
    expect((await caught(reports.getById(REPORT_1))).status).toBe(404);
    expect(seen).toEqual([]);
    serve({ [`GET /portal/me/reports/${REPORT_1}`]: { status: 401 }, "GET /portal/me": { status: 401 } });
    expect((await caught(reports.getById(REPORT_1))).status).toBe(401);
    expect(seen).toEqual(["expired"]);
    off();
  });

  it("cannot be talked into another path by a crafted report id", async () => {
    const fn = serve({ "GET /portal/me": { body: patient } });
    await caught(reports.getById("../../admin?x=1"));
    expect(fn.mock.calls[0][0]).toBe("/portal/me/reports/..%2F..%2Fadmin%3Fx%3D1");
    serve({ [`GET /portal/me/reports/${REPORT_1}`]: { body: report1 } });
    await expect(reports.getById(REPORT_1)).resolves.toEqual(report1);
  });
});
