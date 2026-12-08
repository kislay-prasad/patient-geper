import type { Order } from "../../types/api";
import { viewStages } from "../../utils/stages";
import { Icon, type IconName } from "../common/Icon";

const MARK = { failed: "!", cancelled: "×", unknown: "?" } as Record<string, string | undefined>;
const STAGE_ICON: Record<string, IconName> = { order: "order", sample: "drop", qc: "test", analysis: "dna", review: "eye", report: "report" };

/** The six stages. State is written as text as well as drawn, so colour is never the only signal. */
export function StageTracker({ order, compact = false, label = "Test progress" }: { order: Order; compact?: boolean; label?: string }) {
  const stages = viewStages(order);
  return (
    <ol className={compact ? "stages stages-compact" : "stages"} aria-label={label}>
      {stages.map((s) => (
        <li key={s.key} className={`stage stage-${s.tone}`} aria-current={s.tone === "active" ? "step" : undefined}>
          <span className="stage-mark" aria-hidden="true">{s.tone === "done" ? <Icon name="check" size={18} /> : MARK[s.tone] ?? <Icon name={STAGE_ICON[s.key]} size={18} />}</span>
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
