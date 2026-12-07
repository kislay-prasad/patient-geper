import type { PortalOrder } from "../types/api";
import { isCancelled, isQcFailed, viewStages, type Tone } from "../utils/stages";
import { Notice } from "./ui";

const ICON: Record<Tone, string> = { done: "✓", active: "…", pending: "○", failed: "!", cancelled: "✕", unknown: "?" };
const TONE_WORD: Record<Tone, string> = { done: "Completed", active: "In progress", pending: "Not started", failed: "Failed", cancelled: "Cancelled", unknown: "Status" };

export function StageTracker({ order }: { order: PortalOrder }) {
  const stages = viewStages(order.stages);
  const cancelled = isCancelled(order);
  const qcFailed = isQcFailed(order);
  return (
    <div>
      {cancelled && <Notice tone="warn" title="Order cancelled.">This order was cancelled. No further steps will happen for it.</Notice>}
      {qcFailed && !cancelled && (
        <Notice tone="danger" title="Quality check did not pass.">
          The laboratory's quality check for this test did not pass, so this test has not been completed.
          Please contact the laboratory or your clinician.
        </Notice>
      )}
      {stages.length === 0 ? <p className="muted">No progress information is available for this test yet.</p> : (
        <ol className="tracker" aria-label="Test progress">
          {stages.map((s) => {
            // Once the order is cancelled or QC has failed, later stages are shown as they are
            // reported but never styled as success.
            return (
              <li key={s.key} className={`tracker-step tone-${s.tone}`}>
                <span className="tracker-icon" aria-hidden="true">{ICON[s.tone]}</span>
                <span className="tracker-body">
                  <span className="tracker-name">{s.label}</span>
                  <span className="tracker-state">{TONE_WORD[s.tone]}</span>
                  <span className="tracker-text">{s.text}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
