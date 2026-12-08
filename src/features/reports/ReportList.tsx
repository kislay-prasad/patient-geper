import { Link } from "react-router-dom";
import { Icon, type IconName } from "../../components/common/Icon";
import { Badge, Empty, Gate, PageHeader } from "../../components/common/ui";
import { DownloadReport } from "../../components/reports/DownloadReport";
import { useLoad } from "../../hooks/useLoad";
import { reports as reportsApi } from "../../services/reports";
import { getTests } from "../../services/tests";
import { formatDate, shortRef } from "../../utils/format";
import { isStanding, isWithdrawn, newestFirst, reportStatus, testName, type ReportStatusKey } from "../../utils/model";

const ICON: Record<ReportStatusKey, IconName> = { released: "report", amended: "report", superseded: "replace", retracted: "ban", withdrawn: "ban" };

export function ReportList() {
  const load = useLoad((s) => Promise.all([reportsApi.getAll(s), reportsApi.getVersions(s), getTests(s)]));
  return (
    <>
      <PageHeader art="reports" title="Reports Archive" intro="Only reports that have been released to you appear here." />
      <Gate load={load}>
        {([reportList, versions, tests]) => {
          if (!reportList.length) return <Empty title="No reports yet" icon="report"><p>A report appears here after your laboratory releases it to you.</p></Empty>;
          return (
            <ul className="records">
              {newestFirst(reportList).map((r) => {
                const v = versions.find((x) => x.report_id === r.report_id);
                const status = reportStatus(r, v);
                const test = isStanding(r) ? tests.find((t) => t.order_id === r.order_id) : undefined;
                return (
                  <li key={r.report_id} className={`card report report-${status.tone}`}>
                    <span className="report-icon"><Icon name={ICON[status.key]} /></span>
                    <div>
                    <div className="row">
                      <div>
                        <h2><Link to={`/portal/reports/${r.report_id}`}>{test ? `${testName(test)} report` : "Report"}</Link></h2>
                        <p className="muted">
                          Ref {shortRef(r.report_id)} · released {formatDate(r.released_at)}
                          {isWithdrawn(r) && <> · withdrawn {formatDate(r.withdrawn_at)}</>}
                          {v?.amends_report_id && <> · corrects report {shortRef(v.amends_report_id)}</>}
                        </p>
                      </div>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </div>
                    {status.key !== "released" && <p>{status.description}</p>}
                    {!isWithdrawn(r) && (
                      <DownloadReport reportId={r.report_id} label={`Download report (PDF), ref ${shortRef(r.report_id)}`} />
                    )}
                    </div>
                  </li>
                );
              })}
            </ul>
          );
        }}
      </Gate>
    </>
  );
}
