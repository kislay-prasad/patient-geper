import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BAD_NUMBER, PhoneCard, WRONG_PHONE_CODE } from "../../src/features/settings/PhoneCard";

type Status = { available: boolean; saved: string | null; code_sent_to: string | null };
const json = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function serve(initial: Status, reply: { start?: () => Response; confirm?: () => Response } = {}) {
  let state = initial;
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (path: string, init?: RequestInit) => {
    const call = `${init?.method ?? "GET"} ${path}`;
    calls.push(init?.body ? `${call} ${init.body}` : call);
    if (call === "GET /portal/phone") return json(200, state);
    if (call === "POST /portal/phone") return reply.start?.() ?? json(202, { code_sent_to: "+91•••••••210" });
    if (call === "POST /portal/phone/confirm") {
      const r = reply.confirm?.() ?? json(204, null);
      if (r.status === 204) state = { ...state, saved: "+91•••••••210", code_sent_to: null };
      return r;
    }
    if (call === "DELETE /portal/phone") { state = { ...state, saved: null }; return json(204, null); }
    return json(404, {});
  }));
  return calls;
}

afterEach(() => { vi.unstubAllGlobals(); });

describe("the mobile number card", () => {
  it("is not there when the hospital has no text-message service", async () => {
    const calls = serve({ available: false, saved: null, code_sent_to: null });
    const { container } = render(<PhoneCard />);
    await waitFor(() => expect(calls).toContain("GET /portal/phone"));
    expect(container).toBeEmptyDOMElement();
  });

  it("is not there when the status cannot be read", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(404, {})));
    const { container } = render(<PhoneCard />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container).toBeEmptyDOMElement();
  });

  it("asks for a number with its country code before any text is sent", async () => {
    const calls = serve({ available: true, saved: null, code_sent_to: null });
    render(<PhoneCard />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Phone number to text"), "9876543210");
    await user.click(screen.getByRole("button", { name: "Text me a code" }));
    expect(await screen.findByText(BAD_NUMBER)).toBeInTheDocument();
    expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
  });

  it("texts a code, then saves the number once the code is right", async () => {
    const calls = serve({ available: true, saved: null, code_sent_to: null });
    render(<PhoneCard />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Phone number to text"), "+91 98765 43210");
    await user.click(screen.getByRole("button", { name: "Text me a code" }));
    await screen.findByText(/We texted a 6-digit code to \+91•••••••210/);
    await user.type(screen.getByLabelText("Code"), "123 456");
    await user.click(screen.getByRole("button", { name: "Confirm number" }));
    await screen.findByText(/Sign-in codes are texted to \+91•••••••210/);
    expect(calls).toContain('POST /portal/phone {"phone":"+91 98765 43210"}');
    expect(calls).toContain('POST /portal/phone/confirm {"code":"123456"}');
  });

  it("says so for a wrong code and keeps waiting", async () => {
    serve({ available: true, saved: null, code_sent_to: "+91•••••••210" }, { confirm: () => json(401, { detail: "wrong_code" }) });
    render(<PhoneCard />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Code"), "000000");
    await user.click(screen.getByRole("button", { name: "Confirm number" }));
    expect(await screen.findByText(WRONG_PHONE_CODE)).toBeInTheDocument();
    expect(screen.getByLabelText("Code")).toBeInTheDocument();
  });

  it("removes a saved number", async () => {
    const calls = serve({ available: true, saved: "+91•••••••210", code_sent_to: null });
    render(<PhoneCard />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Remove this number" }));
    await screen.findByLabelText("Phone number to text");
    expect(calls).toContain("DELETE /portal/phone");
  });
});
