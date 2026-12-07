import { Link, useParams } from "react-router-dom";
import { Patient } from "../../services/sessions";
import { portal } from "../../services/portal";
import { ApiError } from "../../services/api-client";
import { useLoad } from "../../components/hooks";
import { Badge, Empty, ErrorBanner, Notice, PageHeader, Skeleton } from "../../components/ui";
import { StageTracker } from "../../components/StageTracker";
import { ChangePasswordForm } from "../ChangePassword";
import { ageFromDob, formatDate, formatDateTime, sexLabel } from "../../utils/format";
import { isActive, isCancelled, isQcFailed, isReportReleased } from "../../utils/stages";
import type { PortalReport, PortalReportEntry, PortalWithdrawnReport } from "../../types/api";

const isWithdrawn = (r: PortalReportEntry): r is PortalWithdrawnReport => (r as PortalWithdrawnReport).status === "withdrawn";

export function PortalDashboard() {
  const { user } = Patient.useSession();
  const tests = useLoad(() => portal.tests(), []);
  const reports = useLoad(() => portal.reports(), []);
  const loading = tests.loading || reports.loading;
  const err = tests.error ?? reports.error;
  const list = tests.data ?? [];
  const reps = reports.data ?? [];
  const available = reps.filter((r) => !isWithdrawn(r) && !r.is_retracted);
  const latest = [...reps].sort((a, b) => b.released_at.localeCompare(a.released_at))[0];
  // Counts are computed only from the two portal responses above.
  const stats = [
    { n: list.filter(isActive).length, l: "Tests in progress" },
    { n: list.filter(isReportReleased).length, l: "Tests with a released report" },
    { n: available.length, l: "Reports available" },
  ];
  return (
    <>
      <PageHeader title={user ? `Hello, ${user.name}` : "Welcome"} subtitle="Here is a summary of your tests and reports." />
      {err && <ErrorBanner message={err} onRetry={() => { tests.reload(); reports.reload(); }} />}
      {loading ? <Skeleton rows={2} /> : !err && (
        <>
          <div className="cards">{stats.map((s) => <div key={s.l} className="card stat"><div className="num">{s.n}</div><div className="lbl">{s.l}</div></div>)}</div>
          {list.filter(isQcFailed).length > 0 && <Notice tone="danger" title="Action may be needed.">One of your tests did not pass the laboratory's quality check. See <Link to="/portal/tests">My tests</Link>.</Notice>}
          <div className="card">
            <h2>Latest report</h2>
            {latest ? <p>Released on {formatDate(latest.released_at)}. <Link to={`/portal/reports/${latest.report_id}`}>View details</Link></p> : <p className="muted">No reports have been released to you yet.</p>}
          </div>
        </>
      )}
    </>
  );
}

export function PortalProfile() {
  const res = useLoad(() => portal.me(), []);
  const p = res.data; const age = p ? ageFromDob(p.dob) : null;
  return (
    <>
      <PageHeader title="My details" />
      {res.loading ? <Skeleton rows={3} /> : res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> : p && (
        <div className="card">
          <dl className="dl"><dt>Name</dt><dd>{p.name}</dd><dt>Date of birth</dt><dd>{formatDate(p.dob)}{age !== null && ` (${age} years)`}</dd><dt>Sex</dt><dd>{sexLabel(p.sex)}</dd><dt>Patient reference</dt><dd><code>{p.patient_id}</code></dd></dl>
          <p className="hint" style={{ marginTop: 16 }}>If any of these details are wrong, please contact your hospital. They cannot be changed here.</p>
        </div>)}
    </>
  );
}

export function PortalTests() {
  const res = useLoad(() => portal.tests(), []);
  return (
    <>
      <PageHeader title="My tests" subtitle="Progress is shown in six steps, based on the hospital's records." />
      {res.loading ? <Skeleton /> : res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> :
        !res.data?.length ? <Empty title="You have no tests yet">When your clinician orders a test, it will appear here.</Empty> :
          [...res.data].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((o) => (
            <section key={o.order_id} className="card" aria-label={`Test ordered ${formatDate(o.created_at)}`}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <h2>Test ordered {formatDate(o.created_at)}</h2>
                {isCancelled(o) ? <Badge tone="warn">Cancelled</Badge> : isQcFailed(o) ? <Badge tone="bad">Quality check failed</Badge> : isReportReleased(o) ? <Badge tone="good">Report released</Badge> : <Badge tone="info">In progress</Badge>}
              </div>
              <p className="muted">Reference <code>{o.order_id}</code>{o.cancelled_at && <> · Cancelled {formatDateTime(o.cancelled_at)}</>}</p>
              <StageTracker order={o} />
            </section>))}
    </>
  );
}

export function PortalReports() {
  const res = useLoad(() => portal.reports(), []);
  return (
    <>
      <PageHeader title="My reports" subtitle="Reports your hospital has released to you." />
      <Notice tone="info">This page shows that a report exists and its status. Report documents are not available to download in the portal yet. Please ask your clinician about your results.</Notice>
      {res.loading ? <Skeleton /> : res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> :
        !res.data?.length ? <Empty title="No reports released yet" /> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Report</th><th>Test reference</th><th>Released</th><th>Status</th></tr></thead>
            <tbody>{[...res.data].sort((a, b) => b.released_at.localeCompare(a.released_at)).map((r) => (
              <tr key={r.report_id}>
                <td><Link to={`/portal/reports/${r.report_id}`}><code>{r.report_id}</code></Link></td>
                <td>{isWithdrawn(r) ? "—" : <code>{r.order_id}</code>}</td>
                <td>{formatDate(r.released_at)}</td>
                <td>{isWithdrawn(r) ? <Badge tone="bad">Withdrawn {formatDate(r.withdrawn_at)}</Badge> : r.is_retracted ? <Badge tone="bad">Retracted</Badge> : <Badge tone="good">Released</Badge>}</td>
              </tr>))}</tbody></table></div>)}
    </>
  );
}

export function PortalReportDetail() {
  const { reportId = "" } = useParams();
  // Load the single report; also load the series so an amendment relationship can be shown (patient's own data only).
  const res = useLoad<{ report?: PortalReport; withdrawn?: PortalWithdrawnReport }>(async () => {
    try { return { report: await portal.report(reportId) }; }
    catch (e) {
      // 410: withdrawn — the body is the fixed notice item.
      if (e instanceof ApiError && e.status === 410) return { withdrawn: e.body as PortalWithdrawnReport };
      throw e;
    }
  }, [reportId]);
  const trends = useLoad(() => portal.trends().catch(() => null), []);
  const point = trends.data?.find((t) => t.report_id === reportId);
  return (
    <>
      <PageHeader title="Report details" actions={<Link className="btn" to="/portal/reports">All reports</Link>} />
      {res.loading ? <Skeleton rows={3} /> : res.error ? <ErrorBanner message="This report could not be found." /> : res.data?.withdrawn ? (
        <Notice tone="danger" title="Report withdrawn.">{res.data.withdrawn.notice}</Notice>
      ) : res.data?.report && (
        <div className="card">
          {res.data.report.is_retracted && <Notice tone="danger" title="This report has been retracted.">Please do not rely on it. Contact the laboratory or your clinician.</Notice>}
          <dl className="dl">
            <dt>Report reference</dt><dd><code>{res.data.report.report_id}</code></dd>
            <dt>Test reference</dt><dd><code>{res.data.report.order_id}</code></dd>
            <dt>Released</dt><dd>{formatDateTime(res.data.report.released_at)}</dd>
            <dt>Availability</dt><dd>{res.data.report.is_retracted ? <Badge tone="bad">Retracted</Badge> : <Badge tone="good">Released</Badge>}</dd>
            {point?.amends_report_id && <><dt>Amends</dt><dd>This report corrects <Link to={`/portal/reports/${point.amends_report_id}`}><code>{point.amends_report_id}</code></Link></dd></>}
            {point?.superseded_by_report_id && <><dt>Superseded by</dt><dd>A newer version exists: <Link to={`/portal/reports/${point.superseded_by_report_id}`}><code>{point.superseded_by_report_id}</code></Link></dd></>}
          </dl>
          <p className="hint" style={{ marginTop: 16 }}>The report document itself is not available in the portal. Ask your clinician to go through your results with you.</p>
        </div>)}
    </>
  );
}

export function PortalTimeline() {
  const res = useLoad(() => portal.trends(), []);
  const reps = useLoad(() => portal.reports(), []);
  const withdrawn = new Map((reps.data ?? []).filter(isWithdrawn).map((r) => [r.report_id, r]));
  type Ev = { at: string; tone: "" | "t-bad" | "t-warn"; text: string; id: string };
  const events: Ev[] = [];
  for (const p of res.data ?? []) {
    events.push({ at: p.released_at, tone: "", id: p.report_id, text: p.amends_report_id ? "Report released (corrects an earlier report)" : "Report released" });
    if (p.superseded_by_report_id) events.push({ at: p.released_at, tone: "t-warn", id: p.report_id, text: "This report was later superseded by a newer report" });
    if (p.is_retracted) events.push({ at: p.released_at, tone: "t-bad", id: p.report_id, text: "This report was retracted" });
  }
  for (const w of withdrawn.values()) if (!events.some((e) => e.id === w.report_id && e.tone === "t-bad")) events.push({ at: w.withdrawn_at, tone: "t-bad", id: w.report_id, text: "Report withdrawn" });
  events.sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      <PageHeader title="Timeline" subtitle="The history of your released reports." />
      <Notice tone="info">This shows when reports were released, amended or withdrawn. It is not a graph of test results.</Notice>
      {res.loading ? <Skeleton rows={3} /> : res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> :
        !events.length ? <Empty title="Nothing to show yet">Your timeline will appear once a report has been released to you.</Empty> : (
          <ol className="timeline">{events.map((e, i) => (
            <li key={i} className={e.tone}><div className="when">{formatDateTime(e.at)}</div><div>{e.text}</div><Link to={`/portal/reports/${e.id}`}><code>{e.id}</code></Link></li>))}</ol>)}
    </>
  );
}

export function PortalSettings() {
  const { status, clear } = Patient.useSession();
  return (
    <>
      <PageHeader title="Settings" />
      <div className="card"><h2>Change password</h2>
        <ChangePasswordForm change={portal.changePassword} afterTo="/portal/login" onDone={clear} required={status === "password_change_required"} />
      </div>
    </>
  );
}
