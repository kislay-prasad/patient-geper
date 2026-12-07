import { describe, expect, it } from "vitest";
import type { Test } from "../../src/types/api";
import { firstName, formatDate, shortRef } from "../../src/utils/format";
import { buildTimeline, lastUpdate, matchesFilter, progress, recordNotices, reportStatus, searchTests, sortTests, standing, testStatus, versionChain } from "../../src/utils/model";
import { viewStages } from "../../src/utils/stages";
import { detail, order, REPORT_1, REPORT_2, report1, report2, stages, versions } from "./fixtures";

const make = (over: Partial<Test> = {}): Test => ({ ...order, details: detail, ...over });

describe("progress", () => {
  it("always shows the six stages and says unknown rather than guessing", () => {
    const view = viewStages({ ...order, stages: [{ stage: "order", state: "completed" }, { stage: "qc", state: "something_new" }] });
    expect(view.map((s) => s.key)).toEqual(["order", "sample", "qc", "analysis", "review", "report"]);
    expect(view[1].tone).toBe("unknown");
    expect(view[2].tone).toBe("unknown");
  });

  it("never presents a failed or cancelled test as progress", () => {
    const failed = make({ stages: stages({ qc: "failed", report: "completed" }) });
    expect(testStatus(failed).key).toBe("qc_failed");
    const cancelled = make({ cancelled_at: "2026-03-03T00:00:00Z" });
    expect(testStatus(cancelled).key).toBe("cancelled");
    expect(matchesFilter(cancelled, "completed")).toBe(false);
  });

  it("classifies and counts completed stages", () => {
    const running = make({ stages: stages({ analysis: "not_started", review: "not_started", report: "not_started" }) });
    expect(testStatus(running).key).toBe("in_progress");
    expect(progress(running)).toEqual({ done: 3, total: 6 });
    expect(testStatus(make({ stages: stages({ order: "in_progress", report: "not_started" }) })).key).toBe("preparing");
    expect(testStatus(make()).key).toBe("report_released");
  });

  it("searches, sorts and finds the latest recorded date", () => {
    const a = make();
    const b = make({ order_id: "99999999-0000-4000-8000-000000000000", created_at: "2026-04-01T00:00:00Z", placed_at: null, details: null, stages: stages() });
    expect(sortTests([a, b], "newest")[0]).toBe(b);
    expect(sortTests([a, b], "oldest")[0]).toBe(a);
    expect(searchTests([a, b], "synthetic")).toEqual([a]);
    expect(searchTests([a, b], shortRef(b.order_id).toLowerCase())).toEqual([b]);
    expect(lastUpdate(a, [report2])).toBe(report2.released_at);
  });
});

describe("report state", () => {
  it("distinguishes released, amended, replaced, retracted and withdrawn", () => {
    expect(reportStatus(report1).key).toBe("released");
    expect(reportStatus(report1, versions[0]).key).toBe("superseded");
    expect(reportStatus(report2, versions[1]).key).toBe("amended");
    expect(reportStatus({ ...report1, is_retracted: true }, versions[0]).key).toBe("retracted");
    expect(reportStatus({ status: "withdrawn", report_id: REPORT_1, released_at: "x", withdrawn_at: "y", notice: "Do not rely" }).description).toBe("Do not rely");
  });

  it("walks a version chain from either end and survives a cycle", () => {
    expect(versionChain(REPORT_1, versions).map((v) => v.report_id)).toEqual([REPORT_1, REPORT_2]);
    expect(versionChain(REPORT_2, versions).map((v) => v.report_id)).toEqual([REPORT_1, REPORT_2]);
    const loop = [{ ...versions[0], amends_report_id: REPORT_2 }, { ...versions[1], superseded_by_report_id: REPORT_1 }];
    expect(versionChain(REPORT_1, loop).length).toBeLessThanOrEqual(2);
    expect(versionChain("missing", versions)).toEqual([]);
  });

  it("raises record notices for replaced, withdrawn and failed items only", () => {
    expect(recordNotices([make()], [report1, report2], versions).map((n) => n.title)).toEqual(["A report has a newer version"]);
    const w = { status: "withdrawn" as const, report_id: REPORT_1, released_at: report1.released_at, withdrawn_at: report2.released_at, notice: "n" };
    expect(recordNotices([make({ stages: stages({ qc: "failed" }) })], [w], []).map((n) => n.tone)).toEqual(["danger", "danger"]);
  });
});

describe("timeline and formatting", () => {
  it("lists only recorded events, newest first, and marks the amendment", () => {
    const events = buildTimeline([make({ details: { ...detail, quality_checked_at: null } })], [report1, report2], versions);
    expect(events.map((e) => e.title)).toEqual([
      "Amended report released, replacing the version of 10 Mar 2026",
      "Report released",
      "Analysis completed",
      "Sample received",
      "Test ordered",
    ]);
    expect(events[1].state).toBe("Replaced");
    expect(new Set(events.map((e) => e.key)).size).toBe(events.length);
  });

  it("does not shift calendar dates and leaves unreadable ones alone", () => {
    expect(formatDate("1990-02-03")).toBe("3 Feb 1990");
    expect(formatDate("not a date")).toBe("not a date");
    expect(firstName("  Test   Person ")).toBe("Test");
  });
});

describe("where a test stands", () => {
  it("asks the patient to act only when the records call for it", () => {
    expect(standing(make({ stages: stages({ qc: "failed" }) }))).toMatchObject({ where: "Stopped at the quality check", needsAction: true });
    expect(standing(make({ stages: stages({ qc: "in_progress", analysis: "not_started", review: "not_started", report: "not_started" }) }))).toMatchObject({ where: "Current step: Quality check", needsAction: false });
    expect(standing(make({ stages: stages({ order: "cancelled" }) }))).toMatchObject({ needsAction: false, action: "No further steps will happen." });
  });

  it("names the last completed step, and invents no current one", () => {
    expect(standing(make({ stages: stages({ qc: "not_started", analysis: "not_started", review: "not_started", report: "not_started" }) })).where).toBe("Last completed step: Sample");
    expect(standing(make({ stages: [] })).where).toBe("Status not available");
  });
});
