import { describe, expect, it } from "vitest";
import type { Test } from "../../src/types/api";
import { intentOf } from "../../src/utils/soma-intent";
import { whichTest } from "../../src/utils/soma-which-test";

const test = (order_id: string, test_name: string, created_at: string) => ({ order_id, created_at, details: { test_name } }) as unknown as Test;
const tests = [test("a", "Hereditary Cancer Panel", "2026-01-01"), test("b", "Metabolic Panel", "2026-02-01"), test("c", "Hearing Loss Panel", "2026-03-01")];
const found = (text: string, path = "/portal/dashboard") => whichTest(text, tests, path)?.order_id;

describe("which test a request for a report is about", () => {
  it("is the one named", () => {
    expect(found("Show my metabolic panel report")).toBe("b");
    expect(found("hearing loss report")).toBe("c");
    expect(found("where is the cancer report", "/portal/tests/b")).toBe("a");
  });
  it("is a request for the report even when the name sounds medical", () => {
    expect(intentOf("Show my hereditary cancer report")).toBe("reports");
    expect(intentOf("What is my cancer risk in this report?")).toBe("advice");
  });
  it("is the one whose page is open, when none is named", () => {
    expect(found("report", "/portal/tests/b")).toBe("b");
    expect(found("Show me this report", "/portal/tests/b")).toBe("b");
  });
  it("is none in particular otherwise", () => {
    expect(found("Show my reports", "/portal/tests/b")).toBeUndefined();
    expect(found("Where is my report?")).toBeUndefined();
    expect(found("Show my panel report")).toBeUndefined();
  });
});
