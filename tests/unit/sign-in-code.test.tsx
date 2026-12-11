import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXPIRED_CODE, SignInCode, WRONG_CODE } from "../../src/features/authentication/SignInCode";

const json = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const server = (post: () => Response, waiting: string | null = "al••••@example.test") => {
  const sent: unknown[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_path: string, init?: RequestInit) => {
    if (init?.method !== "POST") return json(200, { sent_to: waiting });
    sent.push(JSON.parse(String(init.body)));
    return post();
  }));
  return sent;
};
const type = async (code: string) => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Code"), code);
  return user;
};

afterEach(() => { vi.unstubAllGlobals(); });

describe("the emailed sign-in code", () => {
  it("says where it went and does not trust the device unless asked", async () => {
    const sent = server(() => json(204, null));
    const done = vi.fn(async () => {});
    render(<SignInCode onSignedIn={done} onRestart={vi.fn()} />);
    await screen.findByText(/al••••@example\.test/);
    const user = await type("123 456");
    await user.click(screen.getByRole("button", { name: "Verify and sign in" }));
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(sent).toEqual([{ code: "123456", trust_device: false }]);
  });

  it("trusts the device when the box is ticked", async () => {
    const sent = server(() => json(204, null));
    render(<SignInCode onSignedIn={vi.fn(async () => {})} onRestart={vi.fn()} />);
    const user = await type("123456");
    await user.click(screen.getByRole("checkbox", { name: "Trust this device for 30 days" }));
    await user.click(screen.getByRole("button", { name: "Verify and sign in" }));
    await waitFor(() => expect(sent).toEqual([{ code: "123456", trust_device: true }]));
  });

  it("lets a wrong code be tried again", async () => {
    server(() => json(401, { detail: "wrong_code" }));
    const done = vi.fn(async () => {});
    render(<SignInCode onSignedIn={done} onRestart={vi.fn()} />);
    const user = await type("000000");
    await user.click(screen.getByRole("button", { name: "Verify and sign in" }));
    await screen.findByText(WRONG_CODE);
    expect(done).not.toHaveBeenCalled();
  });

  it("starts over when the code has expired, or none is waiting", async () => {
    server(() => json(400, { detail: "code_expired" }));
    const restart = vi.fn();
    const { unmount } = render(<SignInCode onSignedIn={vi.fn(async () => {})} onRestart={restart} />);
    const user = await type("000000");
    await user.click(screen.getByRole("button", { name: "Verify and sign in" }));
    await waitFor(() => expect(restart).toHaveBeenCalledWith(EXPIRED_CODE));
    unmount();
    server(() => json(204, null), null);
    const again = vi.fn();
    render(<SignInCode onSignedIn={vi.fn(async () => {})} onRestart={again} />);
    await waitFor(() => expect(again).toHaveBeenCalledWith(EXPIRED_CODE));
  });
});
