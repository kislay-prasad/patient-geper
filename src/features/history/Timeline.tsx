import { Link } from "react-router-dom";
import { Badge, Empty, Gate, PageHeader } from "../../components/common/ui";
import { useLoad } from "../../hooks/useLoad";
import { reports as reportsApi } from "../../services/reports";
import { getTests } from "../../services/tests";
import { formatDateTime } from "../../utils/format";
import { buildTimeline } from "../../utils/model";

export function Timeline() {
  const load = useLoad((s) => Promise.all([getTests(s), reportsApi.getAll(s), reportsApi.getVersions(s)]));
  return (
    <>
      <PageHeader title="Timeline" intro="What has happened with your tests and reports, newest first. Only events with a recorded date are shown." />
      <Gate load={load}>
        {([tests, reportList, versions]) => {
          const events = buildTimeline(tests, reportList, versions);
          if (!events.length) return <Empty title="Nothing here yet"><p>Events appear once your hospital creates a test order.</p></Empty>;
          return (
            <ol className="timeline">
              {events.map((e) => (
                <li key={e.key} className={`timeline-item timeline-${e.tone}`}>
                  <time dateTime={e.at}>{formatDateTime(e.at)}</time>
                  <div className="card">
                    <div className="row">
                      <div>
                        <h2>{e.title}</h2>
                        <p><Link to={e.to}>{e.subject}</Link></p>
                      </div>
                      <Badge tone={e.tone}>Now: {e.state}</Badge>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          );
        }}
      </Gate>
    </>
  );
}
