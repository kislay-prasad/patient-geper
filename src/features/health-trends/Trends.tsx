import { Link } from "react-router-dom";
import { Icon } from "../../components/common/Icon";
import { Badge, Card, Empty, Gate, Notice, PageHeader } from "../../components/common/ui";
import { useLoad } from "../../hooks/useLoad";
import { reports as reportsApi } from "../../services/reports";
import { getTests } from "../../services/tests";
import { formatDate } from "../../utils/format";
import { overview } from "../../utils/overview";

// Health Insights is an OVERVIEW OF THE PATIENT'S OWN RECORDS: how many tests, where each one stands, which reports are
// out and whether any was replaced. The hospital system holds no measurements over time, so no value is charted, scored
// or interpreted here. See docs/PATIENT_PORTAL_HEALTH_TRENDS.md.

export function Trends() {
  const load = useLoad((s) => Promise.all([getTests(s), reportsApi.getAll(s), reportsApi.getVersions(s)]));
  return (
    <>
      <PageHeader art="insights" title="Health Insights" intro="Where your tests and reports stand, taken from your hospital's records." />
      <Gate load={load}>
        {([tests, reportList, versions]) => {
          const o = overview(tests, reportList, versions);
          if (!o.total && !reportList.length) {
            return (
              <Empty title="Nothing to show yet" icon="trend">
                <p>Once your hospital creates a test for you, this page shows where it stands and which reports are ready.</p>
              </Empty>
            );
          }
          return (
            <>
              {o.attention.length > 0 && (
                <Notice tone="warn">
                  <strong>Please contact your hospital.</strong>{" "}
                  {o.attention.map((a) => `${a.name}: ${a.action}`).join(" ")}
                </Notice>
              )}
              <section aria-labelledby="overview-counts">
                <h2 id="overview-counts">At a glance</h2>
                <ul className="overview-counts">
                  <li className="card"><strong>{o.total}</strong><span>{o.total === 1 ? "test" : "tests"}</span></li>
                  <li className="card"><strong>{o.counts.in_progress + o.counts.preparing}</strong><span>in progress</span></li>
                  <li className="card"><strong>{o.released}</strong><span>{o.released === 1 ? "report released" : "reports released"}</span></li>
                  <li className="card"><strong>{o.counts.qc_failed}</strong><span>need attention</span></li>
                  <li className="card"><strong>{o.counts.cancelled}</strong><span>cancelled</span></li>
                </ul>
                {(o.replaced > 0 || o.withdrawn > 0 || o.retracted > 0) && (
                  <p className="muted">
                    {[o.replaced && `${o.replaced} ${o.replaced === 1 ? "report was" : "reports were"} replaced by a newer version`,
                      o.retracted && `${o.retracted} ${o.retracted === 1 ? "report was" : "reports were"} retracted`,
                      o.withdrawn && `${o.withdrawn} ${o.withdrawn === 1 ? "report was" : "reports were"} withdrawn`].filter(Boolean).join(". ")}.
                  </p>
                )}
              </section>
              <Card title="Your tests">
                <ul className="overview-rows">
                  {o.rows.map((r) => (
                    <li key={r.order_id}>
                      <div>
                        <h3><Link to={`/portal/tests/${r.order_id}`}>{r.name}</Link></h3>
                        <p>{r.where}. Last update {formatDate(r.updated)}.</p>
                      </div>
                      <Badge tone={r.status.tone}>{r.status.label}</Badge>
                      {r.reports.length > 0 && <Link to="/portal/reports">{r.reports.length === 1 ? "View report" : `View ${r.reports.length} reports`}<Icon name="next" size={16} /></Link>}
                    </li>
                  ))}
                </ul>
              </Card>
              <p className="muted">
                This page only counts what your hospital has recorded. It is not a statement about your health and it does not explain a result.
                To understand a report, ask your doctor or genetic counsellor. Your full history is on your <Link to="/portal/timeline">timeline</Link>.
              </p>
            </>
          );
        }}
      </Gate>
    </>
  );
}
