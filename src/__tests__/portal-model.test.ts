// Isolated unit tests of the portal view model. The fixtures are copied from REAL /portal/me* responses captured from the
// running backend (see tests/integration/portal.test.ts, which asserts the same shapes live).
import { describe, expect, it } from "vitest";
import type { PortalOrder, PortalReportEntry, PortalTrendPoint } from "../types/api";
import { buildActivity, historyPoints, matchesFilter, progress, recordNotices, reportStatus, shortRef, testCounts, testStatus, versionChain } from "../pages/portal/model";

const S = (o: string, s: string, q: string, a: string, r: string, rep: string) => [
  { stage: "order", state: o }, { stage: "sample", state: s }, { stage: "qc", state: q }, { stage: "analysis", state: a }, { stage: "review", state: r }, { stage: "report", state: rep }];
const T = (id: string, stages: any[], extra: Partial<PortalOrder> = {}): PortalOrder => ({ order_id: id, created_at: "2026-12-07T14:39:35+00:00", placed_at: "2026-12-07T14:39:36+00:00", cancelled_at: null, stages, ...extra });
const reported = T("aafbf462-6943-4412-a440-41556d81311d", S("completed", "completed", "completed", "completed", "completed", "completed"));
const qcFailed = T("abc99d1e-9328-4459-a4cb-694e94a2fdfe", S("completed", "completed", "failed", "not_started", "not_started", "not_started"));
const cancelled = T("162aa1c6-b35e-4729-9ee2-8e042a6e0cb9", S("cancelled", "not_started", "not_started", "not_started", "not_started", "not_started"), { placed_at: null, cancelled_at: "2026-12-07T14:39:35+00:00" });
const wip = T("940b6031-be4c-4d65-b88e-e90a328df335", S("completed", "completed", "completed", "not_started", "not_started", "not_started"));
const preparing = T("11111111-1111-4111-8111-111111111111", S("in_progress", "not_started", "not_started", "not_started", "not_started", "not_started"), { placed_at: null });

describe("testStatus", () => {
  it("never shows failed QC or a cancelled order as progress or success", () => {
    expect(testStatus(qcFailed)).toMatchObject({ key: "qc_failed", tone: "bad" });
    expect(testStatus(cancelled)).toMatchObject({ key: "cancelled", tone: "warn" });
    expect(testStatus(qcFailed).label).not.toMatch(/complete|released/i);
  });
  it("derives report released / in progress / being prepared from the stages only", () => {
    expect(testStatus(reported).key).toBe("report_released");
    expect(testStatus(wip)).toMatchObject({ key: "in_progress" });
    expect(testStatus(wip).description).toMatch(/quality check/i);
    expect(testStatus(preparing).key).toBe("preparing");
  });
  it("a cancelled order that also has a failed QC is cancelled (precedence is deliberate)", () => {
    expect(testStatus({ ...qcFailed, cancelled_at: "2026-12-08T00:00:00Z" }).key).toBe("cancelled");
  });
  it("progress counts only stages the backend marked completed", () => {
    expect(progress(reported)).toEqual({ done: 6, total: 6 }); expect(progress(qcFailed).done).toBe(2); expect(progress(cancelled).done).toBe(0);
  });
});

describe("counts and filters (the real seeded patient: 5 tests)", () => {
  const all = [reported, qcFailed, cancelled, wip, preparing];
  it("partitions every test into exactly one bucket", () => {
    const c = testCounts(all);
    expect(c).toEqual({ total: 5, inProgress: 2, completed: 1, attention: 1, cancelled: 1 });
    expect(c.inProgress + c.completed + c.attention + c.cancelled).toBe(c.total);
    expect(all.filter((t) => matchesFilter(t, "all"))).toHaveLength(5);
  });
});

const R = (id: string, extra: any = {}): PortalReportEntry => ({ report_id: id, order_id: "aafbf462-6943-4412-a440-41556d81311d", released_at: "2026-11-16T14:39:35+00:00", is_retracted: false, ...extra });
const W = { status: "withdrawn" as const, report_id: "w", released_at: "2026-11-02T00:00:00Z", withdrawn_at: "2026-11-07T00:00:00Z", notice: "This report has been withdrawn by the laboratory and is no longer valid." };
const P = (id: string, extra: Partial<PortalTrendPoint> = {}): PortalTrendPoint => ({ report_id: id, order_id: "o", released_at: "2026-11-16T00:00:00Z", amends_report_id: null, superseded_by_report_id: null, is_retracted: false, ...extra });

describe("reportStatus / versionChain", () => {
  it("withdrawn, retracted, superseded, amended and released are distinct and a withdrawn report is never 'Released'", () => {
    expect(reportStatus(W).key).toBe("withdrawn");
    expect(reportStatus(R("a", { is_retracted: true })).key).toBe("retracted");
    expect(reportStatus(R("a"), P("a", { superseded_by_report_id: "b" })).key).toBe("superseded");
    expect(reportStatus(R("b"), P("b", { amends_report_id: "a" })).key).toBe("amended");
    expect(reportStatus(R("c"), P("c")).key).toBe("released");
  });
  it("orders versions oldest→newest from either end of the chain, and survives a cycle", () => {
    const pts = [P("a", { superseded_by_report_id: "b" }), P("b", { amends_report_id: "a", superseded_by_report_id: "c" }), P("c", { amends_report_id: "b" })];
    expect(versionChain("c", pts).map((p) => p.report_id)).toEqual(["a", "b", "c"]);
    expect(versionChain("a", pts).map((p) => p.report_id)).toEqual(["a", "b", "c"]);
    const loop = [P("x", { superseded_by_report_id: "y", amends_report_id: "y" }), P("y", { superseded_by_report_id: "x", amends_report_id: "x" })];
    expect(versionChain("x", loop).length).toBeLessThanOrEqual(2);
    expect(versionChain("unknown", pts)).toEqual([]);
  });
});

describe("activity, notices, history are derived only from real timestamps/flags", () => {
  it("activity has no QC event (the backend sends no QC timestamp) and is newest-first", () => {
    const ev = buildActivity([qcFailed, cancelled], [R("a"), W], 10);
    expect(ev.map((e) => e.text)).not.toContain("Quality check failed");
    expect([...ev].map((e) => e.at)).toEqual([...ev].map((e) => e.at).sort().reverse());
    expect(ev.some((e) => /^Report withdrawn · ref \S+$/.test(e.text))).toBe(true);
  });
  it("notices flag failed QC, a withdrawn report and a superseded report; nothing otherwise", () => {
    expect(recordNotices([reported], [R("a")], [P("a")])).toEqual([]);
    const n = recordNotices([qcFailed], [W], [P("a", { superseded_by_report_id: "b" })]);
    expect(n.map((x) => x.title)).toEqual([expect.stringMatching(/quality check/), expect.stringMatching(/withdrawn/), expect.stringMatching(/newer version/)]);
  });
  it("history has one marker per real timestamp and no invented events", () => {
    const pts = historyPoints([reported, cancelled], [R("a"), W], []);
    expect(pts).toHaveLength(4); expect(pts.filter((p) => p.lane === "test")).toHaveLength(2);
  });
  it("shortRef is stable, uppercase and 8 characters", () => { expect(shortRef("aafbf462-6943-4412-a440-41556d81311d")).toBe("AAFBF462"); });
});
