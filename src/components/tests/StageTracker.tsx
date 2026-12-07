import type { Order } from "../../types/api";
import { viewStages } from "../../utils/stages";

const MARK = { done: "✓", active: "•", pending: "", failed: "!", cancelled: "×", unknown: "?" } as const;

/** The six stages. State is written as text as well as drawn, so colour is never the only signal. */
export function StageTracker({ order, compact = false }: { order: Order; compact?: boolean }) {
  const stages = viewStages(order);
  return (
    <ol className={compact ? "stages stages-compact" : "stages"} aria-label="Test progress">
      {stages.map((s, i) => (
        <li key={s.key} className={`stage stage-${s.tone}`}>
          <span className="stage-mark" aria-hidden="true">{MARK[s.tone] || i + 1}</span>
          <div>
            <span className="stage-label">{s.label}</span>
            <span className={compact ? "sr-only" : "stage-state"}>{s.stateLabel}</span>
            {!compact && <p className="muted">{s.text}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
