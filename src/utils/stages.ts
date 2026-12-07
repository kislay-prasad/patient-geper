import type { PortalOrder, PortalStage } from "../types/api";

// The six derived stages the portal returns (clinical.data_access.PORTAL_STAGES).
// We render ONLY these. No sequencing / extraction / variant-calling stages are invented.
export const STAGE_ORDER = ["order", "sample", "qc", "analysis", "review", "report"] as const;
export type StageKey = (typeof STAGE_ORDER)[number];

export const STAGE_LABEL: Record<StageKey, string> = {
  order: "Order", sample: "Sample", qc: "Quality check", analysis: "Analysis", review: "Review", report: "Report",
};

export type Tone = "done" | "active" | "pending" | "failed" | "cancelled" | "unknown";

export interface StageView { key: StageKey; label: string; state: string; tone: Tone; text: string; }

// Plain-language text per supported (stage, state). Anything the backend sends that is NOT
// in this table is shown verbatim with a neutral tone, never silently mapped to "pending".
const TEXT: Record<string, Record<string, { tone: Tone; text: string }>> = {
  order: {
    in_progress: { tone: "active", text: "Your test has been ordered." },
    completed: { tone: "done", text: "Your test order is complete." },
    cancelled: { tone: "cancelled", text: "This order was cancelled." },
  },
  sample: {
    not_started: { tone: "pending", text: "Not yet received." },
    completed: { tone: "done", text: "Sample received." },
  },
  qc: {
    not_started: { tone: "pending", text: "Not started." },
    in_progress: { tone: "active", text: "Quality check in progress." },
    completed: { tone: "done", text: "Quality check completed." },
    failed: { tone: "failed", text: "The quality check did not pass." },
  },
  analysis: {
    not_started: { tone: "pending", text: "Not started." },
    completed: { tone: "done", text: "Analysis recorded." },
  },
  review: {
    not_started: { tone: "pending", text: "Not started." },
    in_progress: { tone: "active", text: "Under review." },
    completed: { tone: "done", text: "Review completed." },
  },
  report: {
    not_started: { tone: "pending", text: "Not yet available." },
    completed: { tone: "done", text: "Report released." },
  },
};

export function viewStages(stages: PortalStage[]): StageView[] {
  const byKey = new Map(stages.map((s) => [s.stage, s.state]));
  const out: StageView[] = [];
  for (const key of STAGE_ORDER) {
    const state = byKey.get(key);
    if (state === undefined) continue; // backend did not send it: do not fabricate it
    const known = TEXT[key]?.[state];
    out.push({ key, label: STAGE_LABEL[key], state, tone: known?.tone ?? "unknown", text: known?.text ?? state.replace(/_/g, " ") });
  }
  return out;
}

export const stageState = (o: PortalOrder, key: StageKey) => o.stages.find((s) => s.stage === key)?.state;
export const isCancelled = (o: PortalOrder) => Boolean(o.cancelled_at) || stageState(o, "order") === "cancelled";
export const isQcFailed = (o: PortalOrder) => stageState(o, "qc") === "failed";
export const isReportReleased = (o: PortalOrder) => !isCancelled(o) && !isQcFailed(o) && stageState(o, "report") === "completed";
/** Active = neither cancelled, QC-failed nor reported. */
export const isActive = (o: PortalOrder) => !isCancelled(o) && !isQcFailed(o) && stageState(o, "report") !== "completed";
