import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { portal } from "../../services/portal";
import { useLoad } from "../../components/hooks";
import { useVersionInfo } from "./data";
import { Empty, ErrorBanner, PageHeader, Skeleton } from "../../components/ui";
import { StageTracker } from "../../components/StageTracker";
import { formatDate, formatDateTime, UUID_RE } from "../../utils/format";
import { isStanding, matchesFilter, progress, progressTone, reportStatus, shortRef, testCounts, testStatus, type TestFilter } from "./model";
import { BackLink, ProgressBar, Ref, SectionCard, StatusBadge, Unavailable, usePageTitle, VersionInfoWarning } from "./parts";

const FILTERS: { key: TestFilter; label: string }[] = [
  { key: "all", label: "All" }, { key: "in_progress", label: "In progress" }, { key: "completed", label: "Completed" },
  { key: "attention", label: "Needs attention" }, { key: "cancelled", label: "Cancelled" },
];

export function PortalTests() {
  usePageTitle("My tests");
  const res = useLoad(() => portal.tests(), []);
  const [filter, setFilter] = useState<TestFilter>("all");
  const all = [...(res.data ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const counts = testCounts(all);
  const countFor: Record<TestFilter, number> = { all: counts.total, in_progress: counts.inProgress, completed: counts.completed, attention: counts.attention, cancelled: counts.cancelled };
  const shown = all.filter((o) => matchesFilter(o, filter));
  return (
    <>
      <PageHeader title="My tests" subtitle="Progress is shown in six steps, taken from your hospital's records." />
      {res.loading ? <Skeleton /> : res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> :
        !all.length ? <Empty title="You have no tests yet">When your clinician orders a test, it will appear here.</Empty> : (
          <>
            <div className="pp-chips" role="group" aria-label="Filter tests">
              {FILTERS.map((f) => <button key={f.key} type="button" className="pp-chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label} ({countFor[f.key]})</button>)}
            </div>
            {!shown.length ? <Empty title="No tests in this view" /> : shown.map((o) => { const s = testStatus(o); const p = progress(o); return (
              <section key={o.order_id} className="pp-card">
                <div className="pp-row">
                  <h2><Link to={`/portal/tests/${o.order_id}`}>Test ordered {formatDate(o.created_at)}</Link></h2>
                  <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
                </div>
                <p className="muted"><Ref id={o.order_id} label="Test reference" /></p>
                <ProgressBar done={p.done} total={p.total} tone={progressTone(s.tone)} />
                <StageTracker order={o} />
              </section>); })}
          </>)}
    </>
  );
}

export function PortalTestDetail() {
  usePageTitle("Test details");
  const { orderId = "" } = useParams();
  const tests = useLoad(() => portal.tests(), []);
  const reports = useLoad(() => portal.reports().catch(() => []), []);
  const trends = useVersionInfo();
  // There is no single-test endpoint: the detail is the same real list, filtered client-side. An id that is not the
  // patient's own is simply absent from the list, so no request is ever made with an identifier the caller typed.
  const o = UUID_RE.test(orderId) ? tests.data?.find((t) => t.order_id === orderId) : undefined;
  const mine = (reports.data ?? []).filter(isStanding).filter((r) => r.order_id === orderId);
  const points = new Map(trends.points.map((p) => [p.report_id, p]));
  return (
    <>
      <BackLink to="/portal/tests">All tests</BackLink>
      {tests.loading ? <Skeleton rows={4} /> : tests.error ? <ErrorBanner message={tests.error} onRetry={tests.reload} /> : !o ? (
        <Empty title="This test could not be found">It may not belong to your account. <Link to="/portal/tests">Back to My tests</Link></Empty>
      ) : (() => { const s = testStatus(o); const p = progress(o); return (
        <>
          <PageHeader title={`Test ordered ${formatDate(o.created_at)}`} actions={<StatusBadge tone={s.tone}>{s.label}</StatusBadge>} />
          {s.key !== "cancelled" && s.key !== "qc_failed" && <p>{s.description}</p>}
          <SectionCard title="Progress"><ProgressBar done={p.done} total={p.total} tone={progressTone(s.tone)} /><StageTracker order={o} />
            <p className="hint" style={{ marginTop: 12 }}>These six steps are worked out from your hospital's records. They show what has been recorded so far, not a prediction.</p></SectionCard>
          <SectionCard title="Details">
            <dl className="pp-dl">
              <dt>Ordered</dt><dd>{formatDateTime(o.created_at)}</dd>
              <dt>Placed with the laboratory</dt><dd>{o.placed_at ? formatDateTime(o.placed_at) : "Not yet"}</dd>
              {o.cancelled_at && <><dt>Cancelled</dt><dd>{formatDateTime(o.cancelled_at)}</dd></>}
              <dt>Test name</dt><dd className="muted">Not shown. The portal does not receive the name of the test yet.</dd>
              <dt>Reference</dt><dd><Ref id={o.order_id} label="Test reference" /></dd>
            </dl>
          </SectionCard>
          <SectionCard title="Reports for this test">
            <VersionInfoWarning failed={trends.failed} onRetry={trends.reload} />
            {reports.loading ? <Skeleton rows={1} /> : !mine.length ? <p className="muted">{s.key === "report_released" ? "The report is listed under My reports." : "No report has been released for this test yet."}</p> : (
              <ul className="pp-list">{mine.map((r) => { const rs = reportStatus(r, points.get(r.report_id)); return (
                <li key={r.report_id}><div className="pp-row"><Link to={`/portal/reports/${r.report_id}`}>Report {shortRef(r.report_id)} · released {formatDate(r.released_at)}</Link><StatusBadge tone={rs.tone}>{rs.label}</StatusBadge></div></li>); })}</ul>)}
          </SectionCard>
          <Unavailable title="Priority and test name">The portal is not sent the priority or the name of a test, so they are not shown.</Unavailable>
        </>); })()}
    </>
  );
}
