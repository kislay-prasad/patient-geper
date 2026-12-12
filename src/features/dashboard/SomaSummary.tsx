import { DownloadReport } from "../../components/reports/DownloadReport";
import type { ReportSummary } from "../../types/api";

/** The sealed report summary on screen, in its own words. */
export function SomaSummary({ summary, name }: { summary: ReportSummary; name: string }) {
  return (
    <div className="soma-summary">
      <p><strong>Summary: {name}</strong></p>
      {summary.items.map((i) => (
        <section key={i.analysis_type}>
          <h3>{i.title}</h3>
          <p>{i.text}</p>
        </section>
      ))}
      <h3>Next steps</h3>
      <p>{summary.next_steps}</p>
      <h3>About this summary</h3>
      <p>{summary.limits}</p>
      <DownloadReport reportId={summary.report_id} />
    </div>
  );
}
