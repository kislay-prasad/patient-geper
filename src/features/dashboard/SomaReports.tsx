import { Link } from "react-router-dom";
import { Gate } from "../../components/common/ui";
import { DownloadReport } from "../../components/reports/DownloadReport";
import { useLoad } from "../../hooks/useLoad";
import { reports as reportsApi } from "../../services/reports";
import { getTests } from "../../services/tests";
import { formatDate, shortRef } from "../../utils/format";
import { isStanding, newestFirst, reportStatus, testName } from "../../utils/model";

/** Only reports that stand are offered for download; each download is checked by the patient API. */
export function SomaReports({ orderId }: { /** Only this test's report. */ orderId?: string }) {
  const load = useLoad((s) => Promise.all([getTests(s), reportsApi.getAll(s), reportsApi.getVersions(s)]));
  return (
    <Gate load={load}>
      {([tests, all, versions]) => {
        const standing = newestFirst(all.filter((r) => ["released", "amended"].includes(reportStatus(r, versions.find((v) => v.report_id === r.report_id)).key)));
        const current = orderId ? standing.filter((r) => isStanding(r) && r.order_id === orderId) : standing;
        return (
          <>
            <p><strong>{current.length === 0 ? "No current report has been released to you yet." : current.length === 1 ? "Here is your report." : `Here are your ${current.length} reports.`}</strong></p>
            <ul className="soma-list">
              {current.map((r) => {
                const test = isStanding(r) ? tests.find((t) => t.order_id === r.order_id) : undefined;
                const name = test ? testName(test) : "Report";
                return (
                  <li key={r.report_id}>
                    <p>{name}<br /><span className="muted">Ref {shortRef(r.report_id)} · released {formatDate(r.released_at)}</span></p>
                    <DownloadReport reportId={r.report_id} />
                  </li>
                );
              })}
            </ul>
            {all.length > standing.length && <p className="muted">Replaced, withdrawn or retracted reports are not offered here.</p>}
            <p><Link to={current.length ? "/portal/reports" : "/portal/tests"}>{current.length ? "Open Reports Archive" : "See where your tests are"}</Link></p>
          </>
        );
      }}
    </Gate>
  );
}
