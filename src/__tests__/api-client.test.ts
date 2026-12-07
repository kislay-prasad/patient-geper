import { afterEach, vi } from "vitest";
import { api, ApiError, errorMessage, onUnauthorized, realmOf } from "../services/api-client";

const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => vi.restoreAllMocks());

describe("api client", () => {
  it("routes realms by path", () => {
    expect(realmOf("/portal/me")).toBe("patient"); expect(realmOf("/clinic/patients")).toBe("staff"); expect(realmOf("/auth/me")).toBe("staff");
  });
  it("sends same-origin credentials and no auth header of its own", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(200, { ok: 1 }));
    await api("/clinic/patients", { query: { q: "ab", sex: undefined, limit: 5 } });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/clinic/patients?q=ab&limit=5");
    expect(init.credentials).toBe("same-origin");
    expect(JSON.stringify(init.headers)).not.toMatch(/authorization/i);
  });
  it("handles 204", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
    await expect(api("/portal/logout", { method: "POST" })).resolves.toBeUndefined();
  });
  it("retries a GET once on network failure but never a POST", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("net"));
    await expect(api("/clinic/patients")).rejects.toMatchObject({ status: 0 });
    expect(f).toHaveBeenCalledTimes(2);
    f.mockClear();
    await expect(api("/clinic/patients", { method: "POST", body: {} })).rejects.toBeInstanceOf(ApiError);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("a 401 notifies ONLY the matching realm", async () => {
    const staff = vi.fn(), patient = vi.fn();
    const u1 = onUnauthorized("staff", staff), u2 = onUnauthorized("patient", patient);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(401, { detail: "Authentication failed." }));
    await expect(api("/portal/me/tests")).rejects.toBeInstanceOf(ApiError);
    expect(patient).toHaveBeenCalledTimes(1); expect(staff).not.toHaveBeenCalled();
    u1(); u2();
  });
  it("a login 401 is not 'session expired'", async () => {
    const patient = vi.fn(); const u = onUnauthorized("patient", patient);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(401, { detail: "x" }));
    await expect(api("/portal/login", { method: "POST", body: {}, expectUnauthorized: true })).rejects.toBeDefined();
    expect(patient).not.toHaveBeenCalled(); u();
  });
  it("recognises password_change_required and 422 without echoing input", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(reply(403, { detail: "password_change_required" }));
    const e1 = (await api<unknown>("/portal/me").catch((e) => e)) as ApiError;
    expect(e1.passwordChangeRequired).toBe(true);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(reply(422, { detail: [{ input: "secret-value", msg: "bad" }] }));
    const e2 = (await api<unknown>("/clinic/patients", { method: "POST", body: {} }).catch((e) => e)) as ApiError;
    expect(errorMessage(e2)).not.toContain("secret-value");
  });
  it("maps statuses to messages", () => {
    expect(errorMessage(new ApiError(403, "x"))).toMatch(/permission/);
    expect(errorMessage(new ApiError(404, "x"))).toMatch(/not be found/);
    expect(errorMessage(new ApiError(500, "x"))).toMatch(/problem/);
  });
});
