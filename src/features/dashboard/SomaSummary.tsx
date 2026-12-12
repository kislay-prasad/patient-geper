import { DownloadReport } from "../../components/reports/DownloadReport";
import type { ReportSummary } from "../../types/api";
import { TEST_RECORD } from "../../utils/soma-summary";

/** The approved patient report on screen, in its own words. */
export function SomaSummary({ summary }: { summary: ReportSummary }) {
  return (
    <div className="soma-summary">
      <p><strong>{summary.test_name}</strong></p>
      {summary.synthetic && <p><strong>{TEST_RECORD}</strong></p>}
      <p>{summary.introduction}</p>
      {summary.sections.map((s) => (
        <section key={s.heading}>
          <h3>{s.heading}</h3>
          <ul>
            {s.findings.map((f, n) => (
              <li key={n}>
                <strong>{f.gene || "Gene not named"}</strong>: {f.classification}
                {(f.conditions.length > 0 || f.condition_statement) && <><br />{summary.condition_label}: {f.conditions.join("; ") || f.condition_statement}</>}
              </li>
            ))}
          </ul>
          <p>{s.meaning}</p>
          <p>{s.significance}</p>
          <h4>What this does not tell you</h4>
          <p>{s.limitations}</p>
          <h4>Next steps</h4>
          <p>{s.follow_up}</p>
        </section>
      ))}
      <h3>What to do next</h3>
      <p>{summary.follow_up}</p>
      <h3>Limitations of this test</h3>
      <p>{summary.limitations}</p>
      <p>{summary.general_guidance}</p>
      <DownloadReport reportId={summary.report_id} />
    </div>
  );
}
