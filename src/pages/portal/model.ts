// Patient-portal view model. PURE functions over what the /portal/me* endpoints really return -- nothing here is
// fetched, invented or estimated. Every value shown to a patient is either a field the backend sent, a count of those
// fields, or fixed explanatory text.
import type { PortalOrder, PortalReport, PortalReportEntry, PortalTrendPoint, PortalWithdrawnReport } from "../../types/api";
import { STAGE_ORDER, isCancelled, isQcFailed, stageState, viewStages } from "../../utils/stages";

export const isWithdrawn = (r: PortalReportEntry): r is PortalWithdrawnReport => (r as PortalWithdrawnReport).status === "withdrawn";
export const isStanding = (r: PortalReportEntry): r is PortalReport => !isWithdrawn(r);

/** A short, human-quotable reference. The full identifier is only revealed on a detail page, on request. */
export const shortRef = (id: string) => id.replace(/-/g, "").slice(0, 8).toUpperCase();

// ── tests ────────────────────────────────────────────────────────────────────────────────────────────────────────
export type StatusTone = "neutral" | "good" | "warn" | "bad" | "info";
export type TestStatusKey = "cancelled" | "qc_failed" | "report_released" | "preparing" | "in_progress";
export interface TestStatus { key: TestStatusKey; label: string; tone: StatusTone; description: string }

/**
 * Overall status of one test, from the backend-derived stages only. Order of precedence is deliberate:
 * a cancelled order and a failed quality check are NEVER presented as progress or success.
 */
export function testStatus(o: PortalOrder): TestStatus {
  if (isCancelled(o)) return { key: "cancelled", label: "Cancelled", tone: "warn", description: "This test was cancelled, so no further steps will happen for it." };
  if (isQcFailed(o)) return { key: "qc_failed", label: "Quality check failed", tone: "bad", description: "The laboratory's quality check did not pass, so this test has not been completed. Please contact the laboratory or your clinician." };
  if (stageState(o, "report") === "completed") return { key: "report_released", label: "Report released", tone: "good", description: "A report for this test has been released to you." };
  if (stageState(o, "order") === "in_progress") return { key: "preparing", label: "Being prepared", tone: "neutral", description: "Your clinician has started this order but it has not been placed with the laboratory yet." };
  const last = [...viewStages(o.stages)].reverse().find((s) => s.state === "completed");
  return { key: "in_progress", label: "In progress", tone: "info", description: last ? `Latest step recorded: ${last.label.toLowerCase()} – ${last.text.replace(/\.$/, "").toLowerCase()}.` : "Your test is being processed." };
}

/** "n of 6 steps recorded as complete". A count of stages the backend marks `completed`; not a percentage of a workflow engine. */
export function progress(o: PortalOrder): { done: number; total: number } {
  const total = STAGE_ORDER.length;
  return { done: o.stages.filter((s) => s.state === "completed").length, total };
}

export type TestFilter = "all" | "in_progress" | "completed" | "attention" | "cancelled";
export function matchesFilter(o: PortalOrder, f: TestFilter): boolean {
  const k = testStatus(o).key;
  switch (f) {
    case "all": return true;
    case "in_progress": return k === "in_progress" || k === "preparing";
    case "completed": return k === "report_released";
    case "attention": return k === "qc_failed";
    case "cancelled": return k === "cancelled";
  }
}

export function testCounts(tests: PortalOrder[]) {
  const by = (f: TestFilter) => tests.filter((t) => matchesFilter(t, f)).length;
  return { total: tests.length, inProgress: by("in_progress"), completed: by("completed"), attention: by("attention"), cancelled: by("cancelled") };
}

// ── reports ──────────────────────────────────────────────────────────────────────────────────────────────────────
export type ReportStatusKey = "withdrawn" | "retracted" | "superseded" | "amended" | "released";
export interface ReportStatus { key: ReportStatusKey; label: string; tone: StatusTone; description: string }

export function reportStatus(r: PortalReportEntry, point?: PortalTrendPoint): ReportStatus {
  if (isWithdrawn(r)) return { key: "withdrawn", label: "Withdrawn", tone: "bad", description: r.notice };
  if (r.is_retracted) return { key: "retracted", label: "Retracted", tone: "bad", description: "This report has been retracted. Please do not rely on it. Contact the laboratory or your clinician." };
  if (point?.superseded_by_report_id) return { key: "superseded", label: "Superseded", tone: "warn", description: "A newer version of this report has been released. The newer version replaces this one." };
  if (point?.amends_report_id) return { key: "amended", label: "Amended version", tone: "info", description: "This report was issued to correct an earlier report." };
  return { key: "released", label: "Released", tone: "good", description: "This report has been released to you." };
}

/** The versions of one report in order (oldest → newest), following amendment edges the backend returned. Cycle-safe. */
export function versionChain(reportId: string, points: PortalTrendPoint[]): PortalTrendPoint[] {
  const by = new Map(points.map((p) => [p.report_id, p]));
  let cur = by.get(reportId); if (!cur) return [];
  const seen = new Set<string>();
  while (cur.amends_report_id && by.has(cur.amends_report_id) && !seen.has(cur.report_id)) { seen.add(cur.report_id); cur = by.get(cur.amends_report_id)!; }
  const chain: PortalTrendPoint[] = []; seen.clear();
  let node: PortalTrendPoint | undefined = cur;
  while (node && !seen.has(node.report_id)) {
    chain.push(node); seen.add(node.report_id);
    node = node.superseded_by_report_id ? by.get(node.superseded_by_report_id) : undefined;
  }
  return chain;
}

export const newestFirst = <T extends { released_at: string }>(xs: T[]) => [...xs].sort((a, b) => b.released_at.localeCompare(a.released_at));

// ── dashboard: activity and notices, derived only from timestamps/flags the backend returned ─────────────────────
export interface ActivityEvent { at: string; text: string; to: string; tone: StatusTone; key: string }
/** Bar colour for a test: an in-flight ("info") test is drawn neutral, failed/cancelled are never drawn as success. */
export const progressTone = (t: StatusTone): StatusTone => (t === "info" ? "neutral" : t);

export function buildActivity(tests: PortalOrder[], reports: PortalReportEntry[], limit = 6): ActivityEvent[] {
  const ev: ActivityEvent[] = [];
  for (const t of tests) {
    ev.push({ at: t.created_at, text: `Test ordered · ref ${shortRef(t.order_id)}`, to: `/portal/tests/${t.order_id}`, tone: "neutral", key: `o-${t.order_id}` });
    if (t.cancelled_at) ev.push({ at: t.cancelled_at, text: `Test cancelled · ref ${shortRef(t.order_id)}`, to: `/portal/tests/${t.order_id}`, tone: "warn", key: `c-${t.order_id}` });
  }
  for (const r of reports) {
    ev.push({ at: r.released_at, text: `Report released · ref ${shortRef(r.report_id)}`, to: `/portal/reports/${r.report_id}`, tone: "good", key: `r-${r.report_id}` });
    if (isWithdrawn(r)) ev.push({ at: r.withdrawn_at, text: `Report withdrawn · ref ${shortRef(r.report_id)}`, to: `/portal/reports/${r.report_id}`, tone: "bad", key: `w-${r.report_id}` });
  }
  return ev.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

export interface RecordNotice { tone: "warn" | "danger"; title: string; text: string; to: string; key: string }
/** Alerts a patient should not miss, derived from their own records. This is NOT a notification feed (none exists). */
export function recordNotices(tests: PortalOrder[], reports: PortalReportEntry[], points: PortalTrendPoint[]): RecordNotice[] {
  const out: RecordNotice[] = [];
  for (const t of tests) if (isQcFailed(t) && !isCancelled(t)) out.push({ tone: "danger", title: "A test did not pass quality check", text: "Please contact the laboratory or your clinician.", to: `/portal/tests/${t.order_id}`, key: `q-${t.order_id}` });
  for (const r of reports) {
    if (isWithdrawn(r)) out.push({ tone: "danger", title: "A report was withdrawn", text: "It is no longer valid. Please do not rely on it.", to: `/portal/reports/${r.report_id}`, key: `w-${r.report_id}` });
    else if (r.is_retracted) out.push({ tone: "danger", title: "A report was retracted", text: "Please do not rely on it.", to: `/portal/reports/${r.report_id}`, key: `t-${r.report_id}` });
  }
  for (const p of points) if (p.superseded_by_report_id && !p.is_retracted) out.push({ tone: "warn", title: "A report has a newer version", text: "The newer version replaces the earlier one.", to: `/portal/reports/${p.superseded_by_report_id}`, key: `s-${p.report_id}` });
  return out;
}

// ── history chart ────────────────────────────────────────────────────────────────────────────────────────────────
export interface HistoryPoint { at: string; lane: "test" | "report"; label: string; to: string; tone: StatusTone; key: string }
/** One marker per real timestamp. Lanes: tests ordered, reports released. Withdrawn reports are marked as such. */
export function historyPoints(tests: PortalOrder[], reports: PortalReportEntry[], points: PortalTrendPoint[]): HistoryPoint[] {
  const byId = new Map(points.map((p) => [p.report_id, p]));
  const out: HistoryPoint[] = tests.map((t) => ({ at: t.created_at, lane: "test" as const, label: "Test ordered", to: `/portal/tests/${t.order_id}`, tone: (isCancelled(t) ? "warn" : isQcFailed(t) ? "bad" : "neutral") as StatusTone, key: `t-${t.order_id}` }));
  for (const r of reports) { const s = reportStatus(r, byId.get(r.report_id)); out.push({ at: r.released_at, lane: "report", label: `Report released (${s.label.toLowerCase()})`, to: `/portal/reports/${r.report_id}`, tone: s.tone, key: `r-${r.report_id}` }); }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}
