import { Link } from "react-router-dom";
import { Icon, type IconName } from "../../components/common/Icon";
import { PageHeader } from "../../components/common/ui";

// No endpoint is called: the backend holds no longitudinal measurements. Its `/portal/me/trends` route is report
// amendment history (shown on the timeline), and is not drawn as a health graph. See docs/PATIENT_PORTAL_HEALTH_TRENDS.md.

const INTENDED: Array<[IconName, string, string]> = [
  ["test", "The measurement", "What was measured, with its unit and the date it was taken."],
  ["trend", "Change over time", "How the same measurement compares from one date to another."],
  ["report", "Where it came from", "The released report that each value belongs to."],
];

// Empty places along a level line: no values, no heights, no direction, so it cannot be read as a chart of anyone.
function NothingYet() {
  return (
    <svg className="trends-art" viewBox="0 0 240 120" aria-hidden="true" focusable="false">
      <rect className="trends-art-sheet" x="1" y="1" width="238" height="118" rx="14" />
      <path className="trends-art-rule" d="M28 34h86M28 46h52" />
      <path className="trends-art-line" d="M28 82h184" />
      {[52, 98, 144, 190].map((x) => (
        <g key={x}>
          <circle className="trends-art-slot" cx={x} cy="82" r="9" />
          <path className="trends-art-line" d={`M${x} 96v6`} />
        </g>
      ))}
    </svg>
  );
}

export function Trends() {
  return (
    <>
      <PageHeader art="insights" title="Health Insights" intro="A place to follow measurements recorded about you on different dates." />

      <section className="card trends-state" aria-labelledby="trends-state">
        <NothingYet />
        <div>
          <h2 id="trends-state">No measurements are available</h2>
          <p>The portal does not currently receive any measurements that could be compared over time, so there is nothing to chart.</p>
          <p className="muted">This is not a statement about your health.</p>
          <p>Your tests and reports are listed by date on your timeline.</p>
          <Link className="btn btn-primary" to="/portal/timeline">View your timeline<Icon name="next" size={18} /></Link>
        </div>
      </section>

      <section aria-labelledby="trends-intended">
        <h2 id="trends-intended">What this page is meant to show</h2>
        <p className="muted">If measurements become available to the portal, this page is intended to show:</p>
        <ul className="trends-intended">
          {INTENDED.map(([icon, title, text]) => (
            <li key={title} className="card">
              <span className="trends-icon"><Icon name={icon} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
        <p className="muted">Genetic findings are not measurements and are not charted here. Findings in a released report are in your <Link to="/portal/reports">reports</Link>.</p>
      </section>
    </>
  );
}
