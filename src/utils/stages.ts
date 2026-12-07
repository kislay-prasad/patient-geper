import type { Order } from "../types/api";

// The six stages the backend derives (clinical.data_access.PORTAL_STAGES). Nothing else is shown.
export const STAGE_ORDER = ["order", "sample", "qc", "analysis", "review", "report"] as const;
export type StageKey = (typeof STAGE_ORDER)[number];

export const STAGE_LABEL: Record<StageKey, string> = {
  order: "Order", sample: "Sample", qc: "Quality check", analysis: "Analysis", review: "Review", report: "Report",
};

export type StageTone = "done" | "active" | "pending" | "failed" | "cancelled" | "unknown";
export interface StageView { key: StageKey; label: string; state: string; tone: StageTone; stateLabel: string; text: string }

const TEXT: Record<StageKey, Record<string, [StageTone, string]>> = {
  order: { in_progress: ["active", "Your order is being prepared."], completed: ["done", "Your test has been ordered."], cancelled: ["cancelled", "This order was cancelled."] },
  sample: { not_started: ["pending", "No sample recorded yet."], completed: ["done", "Your sample has been recorded by the laboratory."] },
  qc: { not_started: ["pending", "Not started."], in_progress: ["active", "The laboratory is checking your sample."], completed: ["done", "Your sample passed the laboratory's quality check."], failed: ["failed", "Your sample did not pass the quality check."] },
  analysis: { not_started: ["pending", "Not started."], completed: ["done", "The analysis has been carried out."] },
  review: { not_started: ["pending", "Not started."], in_progress: ["active", "A specialist review is under way."], completed: ["done", "The review is complete."] },
  report: { not_started: ["pending", "No report has been released yet."], completed: ["done", "A report has been released to you."] },
};

const STATE_LABEL: Record<StageTone, string> = { done: "Completed", active: "In progress", pending: "Not started", failed: "Did not pass", cancelled: "Cancelled", unknown: "Unknown" };

/** Always six entries. A stage the backend did not send, or a state we do not know, is shown as "Unknown", never guessed. */
export function viewStages(order: Order): StageView[] {
  const sent = new Map(order.stages.map((s) => [s.stage, s.state]));
  return STAGE_ORDER.map((key) => {
    const state = sent.get(key) ?? "unknown";
    const [tone, text] = TEXT[key][state] ?? ["unknown", "Status not available."];
    return { key, label: STAGE_LABEL[key], state, tone, text, stateLabel: STATE_LABEL[tone] };
  });
}

export const stageState = (o: Order, key: StageKey) => o.stages.find((s) => s.stage === key)?.state;
export const isCancelled = (o: Order) => Boolean(o.cancelled_at) || stageState(o, "order") === "cancelled";
export const isQcFailed = (o: Order) => stageState(o, "qc") === "failed";
