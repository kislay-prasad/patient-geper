import { Link } from "react-router-dom";
import { Badge, Card, Empty, Gate, Notice, PageHeader } from "../../components/common/ui";
import { StageTracker } from "../../components/tests/StageTracker";
import { useLoad } from "../../hooks/useLoad";
import { reports as reportsApi } from "../../services/reports";
import { getTests } from "../../services/tests";
import { firstName, formatDate, shortRef } from "../../utils/format";
import { buildTimeline, isStanding, lastUpdate, matchesFilter, newestFirst, recordNotices, reportStatus, sortTests, testName, testStatus } from "../../utils/model";
import { useSession } from "../authentication/session";

export function Dashboard() {
  const { patient } = useSession();
  const load = useLoad((s) => Promise.all([getTests(s), reportsApi.getAll(s), reportsApi.getVersions(s)]));

  return (
    <>
      <PageHeader title={`Hello, ${firstName(patient?.name ?? "")}`} intro="Follow your genetic tests and read the status of your reports." />
      <Gate load={load}>
        {([tests, reportList, versions]) => {
          if (!tests.length && !reportList.length) {
            return (
              <Empty title="No tests yet">
                <p>Your testing information will appear here once your hospital creates a test order for you.</p>
              </Empty>
            );
          }
          const available = reportList.filter(isStanding).filter((r) => !r.is_retracted);
          const active = sortTests(tests.filter((t) => matchesFilter(t, "in_progress")), "updated", reportList);
          const versionBy = new Map(versions.map((v) => [v.report_id, v]));
          const testBy = new Map(tests.map((t) => [t.order_id, t]));
          const activity = buildTimeline(tests, reportList, versions).slice(0, 5);
          const stats: Array<[string, number, string]> = [
            ["Total tests", tests.length, "/portal/tests"],
            ["In progress", active.length, "/portal/tests?status=in_progress"],
            ["Completed", tests.filter((t) => matchesFilter(t, "completed")).length, "/portal/tests?status=completed"],
            ["Reports available", available.length, "/portal/reports"],
          ];
          return (
            <>
              {recordNotices(tests, reportList, versions).map((n) => (
                <Notice key={n.key} tone={n.tone} title={n.title}><p>{n.text} <Link to={n.to}>View details</Link></p></Notice>
              ))}
              <ul className="stats" aria-label="Testing overview">
                {stats.map(([label, value, to]) => (
                  <li key={label}><Link to={to}><strong>{value}</strong> <span>{label}</span></Link></li>
                ))}
              </ul>
              {active[0] && (
                <Card title={active.length > 1 ? "Your most recently updated active test" : "Your active test"}>
                  <div className="row">
                    <div>
                      <p className="row-title">{testName(active[0])}</p>
                      <p className="muted">Ref {shortRef(active[0].order_id)} · ordered {formatDate(active[0].created_at)} · last update {formatDate(lastUpdate(active[0], reportList))}</p>
                    </div>
                    <Badge tone={testStatus(active[0]).tone}>{testStatus(active[0]).label}</Badge>
                  </div>
                  <StageTracker order={active[0]} compact />
                  <p>{testStatus(active[0]).description}</p>
                  <Link className="btn btn-primary" to={`/portal/tests/${active[0].order_id}`}>View details</Link>
                </Card>
              )}
              <div className="columns">
                <Card title="Recent reports" action={{ to: "/portal/reports", label: "All reports" }}>
                  {reportList.length === 0 ? <p className="muted">No reports have been released to you yet.</p> : (
                    <ul className="list">
                      {newestFirst(reportList).slice(0, 3).map((r) => {
                        const status = reportStatus(r, versionBy.get(r.report_id));
                        const test = isStanding(r) ? testBy.get(r.order_id) : undefined;
                        return (
                          <li key={r.report_id} className="row">
                            <div>
                              <Link to={`/portal/reports/${r.report_id}`} className="row-title">{test ? testName(test) : "Report"} · {shortRef(r.report_id)}</Link>
                              <p className="muted">Released {formatDate(r.released_at)}</p>
                            </div>
                            <Badge tone={status.tone}>{status.label}</Badge>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Card>
                <Card title="Recent activity" action={{ to: "/portal/timeline", label: "Full timeline" }}>
                  <ul className="list">
                    {activity.map((e) => (
                      <li key={e.key}>
                        <Link to={e.to} className="row-title">{e.title}</Link>
                        <p className="muted">{formatDate(e.at)} · {e.subject}</p>
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>
            </>
          );
        }}
      </Gate>
    </>
  );
}
