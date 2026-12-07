import { ageFromDob, formatDate, isValidPastIsoDate } from "../utils/format";
import { isActive, isCancelled, isQcFailed, isReportReleased, viewStages } from "../utils/stages";
import type { PortalOrder } from "../types/api";

const order = (stages: [string, string][], extra: Partial<PortalOrder> = {}): PortalOrder => ({
  order_id: "o1", created_at: "2026-01-01T00:00:00Z", placed_at: null, cancelled_at: null,
  stages: stages.map(([stage, state]) => ({ stage, state })), ...extra,
});

describe("dates", () => {
  it("computes age around the birthday", () => {
    const today = new Date(2026, 5, 15);
    expect(ageFromDob("2000-06-15", today)).toBe(26);
    expect(ageFromDob("2000-06-16", today)).toBe(25);
    expect(ageFromDob("2030-01-01", today)).toBeNull();
    expect(ageFromDob("garbage", today)).toBeNull();
  });
  it("validates real, non-future ISO dates", () => {
    const today = new Date(2026, 5, 15);
    expect(isValidPastIsoDate("2026-06-15", today)).toBe(true);
    expect(isValidPastIsoDate("2026-06-16", today)).toBe(false);
    expect(isValidPastIsoDate("2025-02-30", today)).toBe(false);
    expect(isValidPastIsoDate("15/06/2000", today)).toBe(false);
  });
  it("formats calendar dates without time-zone shift", () => {
    expect(formatDate("1990-03-12")).toBe("12 Mar 1990");
  });
});

describe("stage derivation", () => {
  it("renders only the stages the backend sent, in canonical order", () => {
    const v = viewStages([{ stage: "report", state: "not_started" }, { stage: "order", state: "in_progress" }]);
    expect(v.map((s) => s.key)).toEqual(["order", "report"]);
  });
  it("never invents extra stages", () => {
    const v = viewStages([{ stage: "sequencing", state: "completed" }, { stage: "order", state: "completed" }]);
    expect(v.map((s) => s.key)).toEqual(["order"]);
  });
  it("shows unknown states verbatim with a neutral tone, not as pending", () => {
    const [s] = viewStages([{ stage: "qc", state: "weird_new_state" }]);
    expect(s.tone).toBe("unknown"); expect(s.text).toBe("weird new state");
  });
  it("QC failure is never counted as active or released", () => {
    const o = order([["order", "completed"], ["qc", "failed"], ["report", "completed"]]);
    expect(isQcFailed(o)).toBe(true); expect(isActive(o)).toBe(false); expect(isReportReleased(o)).toBe(false);
  });
  it("cancelled is distinct from in progress", () => {
    const o = order([["order", "cancelled"]], { cancelled_at: "2026-01-02T00:00:00Z" });
    expect(isCancelled(o)).toBe(true); expect(isActive(o)).toBe(false);
    expect(viewStages(o.stages)[0].tone).toBe("cancelled");
  });
  it("released report requires the report stage to be completed", () => {
    expect(isReportReleased(order([["order", "completed"], ["review", "completed"], ["report", "not_started"]]))).toBe(false);
    expect(isReportReleased(order([["order", "completed"], ["report", "completed"]]))).toBe(true);
  });
});
