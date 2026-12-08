import { Link } from "react-router-dom";
import { Badge, Empty, Gate, PageHeader } from "../../components/common/ui";
import { useLoad } from "../../hooks/useLoad";
import { reports as reportsApi } from "../../services/reports";
import { getTests } from "../../services/tests";
import { formatDate, formatTime } from "../../utils/format";
import { buildTimeline, type TimelineEvent } from "../../utils/model";

/** Events arrive newest first, so each day's events are already together. */
function byDay(events: TimelineEvent[]): Array<[string, TimelineEvent[]]> {
  const days = new Map<string, TimelineEvent[]>();
  for (const e of events) {
    const day = formatDate(e.at);
    days.set(day, [...(days.get(day) ?? []), e]);
  }
  return [...days];
}

export function Timeline() {
  const load = useLoad((s) => Promise.all([getTests(s), reportsApi.getAll(s), reportsApi.getVersions(s)]));
  return (
    <>
      <PageHeader art="timeline" title="Genetic Timeline" intro="What has happened with your tests and reports, newest first. Only events with a recorded date are shown." />
      <Gate load={load}>
        {([tests, reportList, versions]) => {
          const events = buildTimeline(tests, reportList, versions);
          if (!events.length) return <Empty title="Nothing here yet" icon="timeline"><p>Events appear once your hospital creates a test order.</p></Empty>;
          // the present status of a test or report is shown once, on its newest event, not repeated on every line
          const latest = new Set<string>();
          const seen = new Set<string>();
          for (const e of events) if (!seen.has(e.to)) { seen.add(e.to); latest.add(e.key); }
          return (
            <ol className="timeline">
              {byDay(events).map(([day, list]) => (
                <li key={day}>
                  <h2>{day}</h2>
                  <ol className="events">
                    {list.map((e) => (
                      <li key={e.key} className={`event event-${e.tone}`}>
                        <time dateTime={e.at}>{formatTime(e.at)}</time>
                        <span className="event-dot" aria-hidden="true" />
                        <div>
                          <h3>{e.title}</h3>
                          <p><Link to={e.to}>{e.subject}</Link></p>
                        </div>
                        {latest.has(e.key) && <Badge tone={e.tone}>Now: {e.state}</Badge>}
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ol>
          );
        }}
      </Gate>
    </>
  );
}
