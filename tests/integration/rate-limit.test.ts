// Needs the API restarted with the production login limit:  scripts/dev-backend/stack.sh api 10
import { describe, expect, it } from "vitest";
import { post, raw } from "./backend";

describe.skipIf(process.env.GEPER_EXPECT_LOGIN_LIMIT !== "10")("login rate limit", () => {
  it("stops answering sign-in attempts from one source", async () => {
    const codes: number[] = [];
    for (let i = 0; i < 13; i++) codes.push((await raw("/portal/login", post({ email: `x${i}@example.test`, password: "wrong password value" }), "")).status);
    expect(codes.slice(0, 10).every((c) => c === 401)).toBe(true);
    expect(codes.slice(10).every((c) => c === 429)).toBe(true);
  });
});
