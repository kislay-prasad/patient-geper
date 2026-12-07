import { Link } from "react-router-dom";
import { Icon, type IconName } from "../../components/common/Icon";
import { Badge, Card, Empty, Gate, PageHeader } from "../../components/common/ui";
import { StageTracker } from "../../components/tests/StageTracker";
import { useLoad } from "../../hooks/useLoad";
import { reports as reportsApi } from "../../services/reports";
import { getTests } from "../../services/tests";
import { firstName, formatDate, shortRef } from "../../utils/format";
import { buildTimeline, isStanding, lastUpdate, matchesFilter, newestFirst, recordNotices, reportStatus, sortTests, standing, testName, testStatus, type NoticeKind, type RecordNotice } from "../../utils/model";
import { useSession } from "../authentication/session";

const SHOWN_TESTS = 3;
const KIND: Record<NoticeKind, [IconName, string]> = {
  qc: ["alert", "Action needed"],
  withdrawn: ["ban", "Withdrawn"],
  retracted: ["ban", "Retracted"],
  newer: ["replace", "Amendment"],
};

/** Every notice is listed; none is collapsed or hidden behind a control. */
function Attention({ notices }: { notices: RecordNotice[] }) {
  if (!notices.length) return null;
  return (
    <section className="attention" aria-labelledby="attention-title">
      <div className="section-head">
        <h2 id="attention-title">Needs your attention<span className="count">{notices.length}</span></h2>
      </div>
      <ul className="alerts">
        {notices.map((n) => (
          <li key={n.key} className={`alert alert-${n.tone}`}>
            <span className="alert-icon"><Icon name={KIND[n.kind][0]} /></span>
            <div>
              <span className="alert-tag">{KIND[n.kind][1]}</span>
              <h3>{n.title}</h3>
              <p>{n.text} <span className="muted">Ref {n.ref}</span></p>
            </div>
            <Link className="alert-link" to={n.to}>View details<span className="sr-only">: {n.title}, ref {n.ref}</span><Icon name="next" size={16} /></Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Dashboard() {
  const { patient } = useSession();
  const load = useLoad((s) => Promise.all([getTests(s), reportsApi.getAll(s), reportsApi.getVersions(s)]));

  return (
    <>
      <PageHeader title={`Hello, ${firstName(patient?.name ?? "")}`} intro="Here is where your genetic tests and reports stand." />
      <Gate load={load}>
        {([tests, reportList, versions]) => {
          if (!tests.length && !reportList.length) {
            return (
              <Empty title="No tests yet" icon="test">
                <p>Your testing information will appear here once your hospital creates a test order for you.</p>
              </Empty>
            );
          }
          const available = reportList.filter(isStanding).filter((r) => !r.is_retracted);
          const active = sortTests(tests.filter((t) => matchesFilter(t, "in_progress")), "updated", reportList);
          const versionBy = new Map(versions.map((v) => [v.report_id, v]));
          const testBy = new Map(tests.map((t) => [t.order_id, t]));
          // report releases are already listed under "Recent reports", so only test events are repeated here
          const activity = buildTimeline(tests, reportList, versions).filter((e) => e.to.startsWith("/portal/tests/")).slice(0, 4);
          const stats: Array<[string, number, string]> = [
            ["Total tests", tests.length, "/portal/tests"],
            ["In progress", active.length, "/portal/tests?status=in_progress"],
            ["Completed", tests.filter((t) => matchesFilter(t, "completed")).length, "/portal/tests?status=completed"],
            ["Reports available", available.length, "/portal/reports"],
          ];
          return (
            <>
              <Attention notices={recordNotices(tests, reportList, versions)} />
              <ul className="stats" aria-label="Testing overview">
                {stats.map(([label, value, to]) => (
                  <li key={label}><Link to={to}><strong>{value}</strong> <span>{label}</span></Link></li>
                ))}
              </ul>
              <div className="split">
                <section aria-labelledby="active-title" className="stack">
                  <div className="section-head">
                    <h2 id="active-title">Active tests</h2>
                    {active.length > SHOWN_TESTS && <Link to="/portal/tests?status=in_progress">View all {active.length} active tests</Link>}
                  </div>
                  {active.length === 0 && <div className="card"><p className="muted">You have no tests in progress.</p></div>}
                  {active.slice(0, SHOWN_TESTS).map((t) => {
                    const status = testStatus(t);
                    return (
                      <article key={t.order_id} className="card test-card">
                        <div className="row">
                          <div>
                            <h3><Link to={`/portal/tests/${t.order_id}`}>{testName(t)}</Link></h3>
                            <p className="muted">Ref {shortRef(t.order_id)} · ordered {formatDate(t.created_at)} · last update {formatDate(lastUpdate(t, reportList))}</p>
                          </div>
                          <Badge tone={status.tone}>{status.label}</Badge>
                        </div>
                        <StageTracker order={t} compact label={`Progress of ${testName(t)}, ref ${shortRef(t.order_id)}`} />
                        <div className="test-card-foot">
                          <div>
                            <p className="standing">{standing(t).where}</p>
                            <p className="muted">{status.description}</p>
                          </div>
                          <Link className="btn btn-small" to={`/portal/tests/${t.order_id}`}>View details<span className="sr-only">: {testName(t)}, ref {shortRef(t.order_id)}</span></Link>
                        </div>
                      </article>
                    );
                  })}
                </section>
                <div className="stack">
                  <Card title="Recent reports" action={{ to: "/portal/reports", label: "All reports" }}>
                    {reportList.length === 0 ? <p className="muted">No reports have been released to you yet.</p> : (
                      <ul className="list recent">
                        {newestFirst(reportList).slice(0, 3).map((r) => {
                          const status = reportStatus(r, versionBy.get(r.report_id));
                          const test = isStanding(r) ? testBy.get(r.order_id) : undefined;
                          return (
                            <li key={r.report_id}>
                              <Link to={`/portal/reports/${r.report_id}`} className="row-title">{test ? testName(test) : "Report"} · {shortRef(r.report_id)}</Link>
                              <p className="muted">Released {formatDate(r.released_at)}</p>
                              <Badge tone={status.tone}>{status.label}</Badge>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </Card>
                  <Card title="Recent test activity" action={{ to: "/portal/timeline", label: "Full timeline" }}>
                    {activity.length === 0 ? <p className="muted">No test activity is recorded yet.</p> : (
                      <ul className="activity">
                        {activity.map((e) => (
                          <li key={e.key} className={`tone-${e.tone}`}>
                            <Link to={e.to}>{e.title}</Link>
                            <p className="muted">{formatDate(e.at)} · {e.subject}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                </div>
              </div>
            </>
          );
        }}
      </Gate>
    </>
  );
}
