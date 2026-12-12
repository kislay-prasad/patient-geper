import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProviderSignIn } from "../../src/features/authentication/ProviderSignIn";

const answers = (status: number, body: unknown) => {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", fn);
  return fn;
};

afterEach(() => { vi.unstubAllGlobals(); });

describe("signing in with Google or Microsoft", () => {
  it("offers what the hospital has set up, as links to the backend", async () => {
    answers(200, { providers: ["google", "microsoft"] });
    render(<ProviderSignIn />);
    expect((await screen.findByRole("link", { name: "Continue with Google" })).getAttribute("href")).toBe("/portal/oauth/google/start");
    expect(screen.getByRole("link", { name: /Continue with Microsoft/ }).getAttribute("href")).toBe("/portal/oauth/microsoft/start");
  });

  it.each([[200, { providers: [] }], [404, { detail: "Not found." }], [200, { providers: ["somebody-else", "toString"] }]])("shows nothing when nothing is set up (%s)", async (status, body) => {
    const fn = answers(status, body);
    const { container } = render(<ProviderSignIn />);
    await waitFor(() => expect(fn).toHaveBeenCalled());
    await new Promise((done) => setTimeout(done, 20));
    expect(container.innerHTML).toBe("");
  });
});
