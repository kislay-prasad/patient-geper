import { Link, useParams } from "react-router-dom";
import { portal } from "../../services/portal";
import { ApiError } from "../../services/api-client";
import { useLoad } from "../../components/hooks";
import { useVersionInfo } from "./data";
import { Empty, ErrorBanner, Notice, PageHeader, Skeleton } from "../../components/ui";
import { formatDate, formatDateTime, UUID_RE } from "../../utils/format";
import { isWithdrawn, newestFirst, reportStatus, shortRef, versionChain } from "./model";
import { BackLink, Ref, SectionCard, StatusBadge, Unavailable, usePageTitle, VersionInfoWarning } from "./parts";
import type { PortalReport, PortalWithdrawnReport } from "../../types/api";

export function PortalReports() {
  usePageTitle("My reports");
  const res = useLoad(() => portal.reports(), []);
  const trends = useVersionInfo();
  const points = new Map(trends.points.map((p) => [p.report_id, p]));
  return (
    <>
      <PageHeader title="My reports" subtitle="Reports your hospital has released to you." />
      <Notice tone="info">This page shows that a report exists and its status. Report documents cannot be downloaded in the portal yet; please ask your clinician about your results.</Notice>
      <VersionInfoWarning failed={trends.failed} onRetry={trends.reload} />
      {res.loading ? <Skeleton /> : res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> :
        !res.data?.length ? <Empty title="No reports released yet">When a report is released to you it will appear here.</Empty> : (
          <ul className="pp-list pp-card" aria-label="Reports">
            {newestFirst(res.data).map((r) => { const s = reportStatus(r, points.get(r.report_id)); return (
              <li key={r.report_id}>
                <div className="pp-row">
                  <Link to={`/portal/reports/${r.report_id}`}><strong>Report released {formatDate(r.released_at)}</strong></Link>
                  <StatusBadge tone={s.tone}>{s.label}{isWithdrawn(r) ? ` ${formatDate(r.withdrawn_at)}` : ""}</StatusBadge>
                </div>
                <p className="muted">Reference {shortRef(r.report_id)}{!isWithdrawn(r) && <> · test <Link to={`/portal/tests/${r.order_id}`}>{shortRef(r.order_id)}</Link></>}</p>
                {s.key !== "released" && <p className="muted">{s.description}</p>}
              </li>); })}
          </ul>)}
    </>
  );
}

type Loaded = { report?: PortalReport; withdrawn?: PortalWithdrawnReport; missing?: boolean };

export function PortalReportDetail() {
  usePageTitle("Report details");
  const { reportId = "" } = useParams();
  const valid = UUID_RE.test(reportId);
  const res = useLoad<Loaded>(async () => {
    if (!valid) return { missing: true }; // never send a malformed identifier to the API
    try { return { report: await portal.report(reportId) }; }
    catch (e) {
      if (e instanceof ApiError && e.status === 410) return { withdrawn: e.body as PortalWithdrawnReport }; // fixed withdrawal notice
      if (e instanceof ApiError && (e.status === 404 || e.status === 400)) return { missing: true };
      throw e;
    }
  }, [reportId]);
  const trends = useVersionInfo();
  const pts = trends.points;
  const chain = versionChain(reportId, pts);
  const point = pts.find((p) => p.report_id === reportId);
  const d = res.data;
  return (
    <>
      <BackLink to="/portal/reports">All reports</BackLink>
      {res.loading ? <Skeleton rows={4} /> : res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> :
        d?.missing ? <Empty title="This report could not be found">It may not belong to your account or may not be available. <Link to="/portal/reports">Back to My reports</Link></Empty> :
        d?.withdrawn ? (
          <>
            <PageHeader title="Report withdrawn" actions={<StatusBadge tone="bad">Withdrawn</StatusBadge>} />
            <Notice tone="danger" title="Please do not rely on this report.">{d.withdrawn.notice}</Notice>
            <SectionCard title="Details"><dl className="pp-dl"><dt>Released</dt><dd>{formatDateTime(d.withdrawn.released_at)}</dd><dt>Withdrawn</dt><dd>{formatDateTime(d.withdrawn.withdrawn_at)}</dd><dt>Reference</dt><dd><Ref id={d.withdrawn.report_id} label="Report reference" /></dd></dl></SectionCard>
          </>
        ) : d?.report && (() => { const s = reportStatus(d.report, point); return (
          <>
            <VersionInfoWarning failed={trends.failed} onRetry={trends.reload} />
            <PageHeader title={`Report released ${formatDate(d.report.released_at)}`} actions={<StatusBadge tone={s.tone}>{s.label}</StatusBadge>} />
            {s.key === "retracted" && <Notice tone="danger" title="This report has been retracted.">{s.description}</Notice>}
            {s.key === "superseded" && <Notice tone="warn" title="A newer version exists.">{s.description} <Link to={`/portal/reports/${point?.superseded_by_report_id}`}>View the newer version</Link></Notice>}
            {s.key === "amended" && <Notice tone="info" title="Amended report.">{s.description} <Link to={`/portal/reports/${point?.amends_report_id}`}>View the earlier version</Link></Notice>}
            <SectionCard title="Details">
              <dl className="pp-dl">
                <dt>Status</dt><dd>{s.label}</dd>
                <dt>Released</dt><dd>{formatDateTime(d.report.released_at)}</dd>
                <dt>Test</dt><dd><Link to={`/portal/tests/${d.report.order_id}`}>View the test ({shortRef(d.report.order_id)})</Link></dd>
                <dt>Reference</dt><dd><Ref id={d.report.report_id} label="Report reference" /></dd>
              </dl>
            </SectionCard>
            {chain.length > 1 && (
              <SectionCard title="Report history">
                <ol className="pp-versions" aria-label="Versions of this report, oldest first">
                  {chain.map((p, i) => <li key={p.report_id} aria-current={p.report_id === reportId ? "true" : undefined}>
                    <span>Version {i + 1}</span>
                    {p.report_id === reportId ? <strong>This report</strong> : <Link to={`/portal/reports/${p.report_id}`}>Report {shortRef(p.report_id)}</Link>}
                    <span className="muted">released {formatDate(p.released_at)}</span>
                    {p.superseded_by_report_id && <StatusBadge tone="warn">Superseded</StatusBadge>}
                    {!p.superseded_by_report_id && !p.is_retracted && <StatusBadge tone="good">Current</StatusBadge>}
                    {p.is_retracted && <StatusBadge tone="bad">Retracted</StatusBadge>}
                  </li>)}
                </ol>
              </SectionCard>)}
            <SectionCard title="Download or view the report document">
              <Unavailable title="Not available in the portal yet">
                The portal can show that a report exists and its status, but the hospital system does not yet provide a secure way for a patient to view or download the report document.
                Please ask your clinician to go through your results with you.
              </Unavailable>
            </SectionCard>
          </>); })()}
    </>
  );
}
