import { Link } from "react-router-dom";
import { Patient } from "../../services/sessions";
import { portal } from "../../services/portal";
import { useLoad } from "../../components/hooks";
import { useVersionInfo } from "./data";
import { Empty, ErrorBanner, Notice, PageHeader, Skeleton } from "../../components/ui";
import { formatDate } from "../../utils/format";
import { buildActivity, isStanding, newestFirst, progress, progressTone, recordNotices, shortRef, testCounts, testStatus } from "./model";
import { ProgressBar, SectionCard, StatusBadge, usePageTitle, VersionInfoWarning } from "./parts";

// Every figure below is a count of rows returned by GET /portal/me/tests and /portal/me/reports. Nothing is estimated.
export function PortalDashboard() {
  usePageTitle("Home");
  const { user } = Patient.useSession();
  const tests = useLoad(() => portal.tests(), []);
  const reports = useLoad(() => portal.reports(), []);
  const trends = useVersionInfo();
  const failed = tests.error ?? reports.error;
  const loading = tests.loading || reports.loading;
  const t = tests.data ?? []; const r = reports.data ?? [];
  const c = testCounts(t);
  const available = r.filter((x) => isStanding(x) && !x.is_retracted).length;
  const notices = recordNotices(t, r, trends.points);
  const recent = [...t].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 4);
  const latest = newestFirst(r.filter(isStanding))[0];
  const first = user?.name.split(" ")[0];
  return (
    <>
      <PageHeader title={first ? `Welcome, ${first}` : "Welcome"} subtitle="A summary of your tests and reports from your hospital's records." />
      {failed && <ErrorBanner message={failed} onRetry={() => { tests.reload(); reports.reload(); }} />}
      {loading ? <Skeleton rows={4} /> : !failed && (
        <>
          <VersionInfoWarning failed={trends.failed} onRetry={trends.reload} />
          {notices.map((n) => <Notice key={n.key} tone={n.tone} title={n.title}>{n.text} <Link to={n.to}>View</Link></Notice>)}
          <div className="pp-grid-stats" aria-label="Summary">
            <div className="pp-stat"><span className="n">{c.total}</span><span className="l">Total tests</span></div>
            <div className="pp-stat"><span className="n">{c.inProgress}</span><span className="l">In progress</span></div>
            <div className="pp-stat"><span className="n">{c.completed}</span><span className="l">Completed (report released)</span></div>
            <div className="pp-stat"><span className="n">{available}</span><span className="l">Reports available</span></div>
          </div>
          {(c.attention > 0 || c.cancelled > 0) && (
            <p className="muted" style={{ marginBottom: 16 }}>
              {c.attention > 0 && <>{c.attention} test{c.attention > 1 ? "s" : ""} did not pass quality check. </>}
              {c.cancelled > 0 && <>{c.cancelled} test{c.cancelled > 1 ? "s were" : " was"} cancelled. </>}
              These are not counted as in progress or completed.
            </p>)}
          <div className="pp-two">
            <SectionCard title="Test progress" aside={<Link to="/portal/tests">All tests</Link>}>
              {!recent.length ? <Empty title="You have no tests yet">When your clinician orders a test, it will appear here.</Empty> : (
                <ul className="pp-list">{recent.map((o) => { const s = testStatus(o); const p = progress(o); return (
                  <li key={o.order_id}>
                    <div className="pp-row"><Link to={`/portal/tests/${o.order_id}`}>Test ordered {formatDate(o.created_at)} · ref {shortRef(o.order_id)}</Link><StatusBadge tone={s.tone}>{s.label}</StatusBadge></div>
                    <ProgressBar done={p.done} total={p.total} tone={progressTone(s.tone)} />
                  </li>); })}</ul>)}
            </SectionCard>
            <div>
              <SectionCard title="Latest report">
                {latest ? <p>Released on {formatDate(latest.released_at)}. <Link to={`/portal/reports/${latest.report_id}`}>View details</Link></p> : <p className="muted">No reports have been released to you yet.</p>}
              </SectionCard>
              <SectionCard title="Recent activity">
                {(() => { const ev = buildActivity(t, r); return !ev.length ? <p className="muted">Nothing yet.</p> : (
                  <ul className="pp-list">{ev.map((e) => <li key={e.key}><div className="pp-row"><Link to={e.to}>{e.text}</Link><span className="muted">{formatDate(e.at)}</span></div></li>)}</ul>); })()}
              </SectionCard>
              <p className="muted">Notifications are not available yet. <Link to="/portal/privacy">Details</Link></p>
            </div>
          </div>
        </>)}
    </>
  );
}
