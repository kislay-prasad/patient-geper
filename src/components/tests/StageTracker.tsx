import type { Order } from "../../types/api";
import { viewStages } from "../../utils/stages";
import { Icon } from "../common/Icon";

const MARK = { failed: "!", cancelled: "×", unknown: "?" } as Record<string, string | undefined>;

/** The six stages. State is written as text as well as drawn, so colour is never the only signal. */
export function StageTracker({ order, compact = false, label = "Test progress" }: { order: Order; compact?: boolean; label?: string }) {
  const stages = viewStages(order);
  return (
    <ol className={compact ? "stages stages-compact" : "stages"} aria-label={label}>
      {stages.map((s, i) => (
        <li key={s.key} className={`stage stage-${s.tone}`} aria-current={s.tone === "active" ? "step" : undefined}>
          <span className="stage-mark" aria-hidden="true">{s.tone === "done" ? <Icon name="check" size={16} /> : MARK[s.tone] ?? i + 1}</span>
          <div className="stage-body">
            <span className="stage-label">{s.label}</span>
            <span className={compact ? "sr-only" : "stage-state"}>{s.stateLabel}</span>
            {!compact && <p className="muted">{s.text}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** A small bar of the same six states, beside text that says how many are completed. */
export function StageMeter({ order }: { order: Order }) {
  return (
    <div className="meter" aria-hidden="true">
      {viewStages(order).map((s) => <span key={s.key} className={`seg-${s.tone}`} />)}
    </div>
  );
}
