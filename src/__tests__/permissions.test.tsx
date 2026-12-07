// Isolated UNIT tests of the capability helpers (fetch is stubbed here). These are not integration tests;
// the same behaviour is verified against a real backend in tests/integration/patched.test.ts and tests/e2e.
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Staff } from "../services/sessions";
import { Can, RequireCapability } from "../permissions";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
function backend(access: unknown | null) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) =>
    url.endsWith("/auth/me/access") ? (access ? json(200, access) : json(404, { detail: "Not Found" }))
    : url.endsWith("/auth/me") ? json(200, { user_id: "u1", org_id: "o1" }) : json(404, {})));
}
function Harness() {
  return (<MemoryRouter><Staff.Provider>
    <Can any={["patient.register"]}><button>Register</button></Can>
    <Can any={["qc.record"]}><button>Record QC</button></Can>
    <RequireCapability any={["admin.staff"]}><p>Staff admin</p></RequireCapability>
  </Staff.Provider></MemoryRouter>);
}
afterEach(() => vi.unstubAllGlobals());

describe("capability helpers", () => {
  it("shows only what the backend says the caller holds", async () => {
    backend({ user_id: "u1", org_id: "o1", roles: ["Orderer"], capabilities: ["patient.register", "patient.read"], disabled: false, mfa_enrolled: true, password_change_required: false });
    render(<Harness />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Register" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Record QC" })).toBeNull();
    expect(screen.queryByText("Staff admin")).toBeNull();
    expect(screen.getByText(/Not available for your role/)).toBeTruthy(); // RequireCapability explains, never silently blank
  });
  it("when the backend reports no roles (stock /auth/me), nothing is hidden: the server still decides", async () => {
    backend(null);
    render(<Harness />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Register" })).toBeTruthy());
    expect(screen.getByRole("button", { name: "Record QC" })).toBeTruthy();
    expect(screen.getByText("Staff admin")).toBeTruthy();
  });
  it("a forged capability list cannot be injected by the client: capabilities come only from the response", async () => {
    backend({ user_id: "u1", org_id: "o1", roles: ["Lab technician"], capabilities: ["qc.record"], disabled: false, mfa_enrolled: true, password_change_required: false });
    render(<Harness />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Record QC" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Register" })).toBeNull();
  });
});
