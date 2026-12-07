import { genome } from "../../services/genome";
import { useLoad } from "../../components/hooks";
import { Empty, ErrorBanner, Notice, Skeleton, Badge } from "../../components/ui";

type Analysis = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- server-defined summary; rendered defensively below

/** Clinician genome view: chromosome-level summary of coordinates and alleles ONLY. No gene, consequence, ClinVar, gnomAD or ACMG data exists in this API. */
export function GenomicsTab({ patientId }: { patientId: string }) {
  const res = useLoad(() => genome.chromosomes(patientId), [patientId]);
  if (res.loading) return <Skeleton rows={4} />;
  if (res.error) return <ErrorBanner message={res.error} onRetry={res.reload} />;
  const analyses = (res.data?.analyses ?? []) as Analysis[];
  return (
    <>
      <Notice tone="info" title="Chromosome-level view.">This shows where reported small variants lie, from the interpretation run. It contains coordinates and alleles only — no gene, consequence, population-frequency or classification evidence. A chromosome with no reported variants is not evidence that it is normal. Viewing is recorded in the audit trail.</Notice>
      {!analyses.length ? <Empty title="No genome analyses for this patient" /> : analyses.map((a, i) => (
        <div className="card" key={i}>
          <h2>Analysis {i + 1} {a.assembly && <Badge tone="neutral">{String(a.assembly)}</Badge>} {a.status && <Badge tone={a.status === "completed" || a.status === "assessed" ? "good" : "warn"}>{String(a.status).replace(/_/g, " ")}</Badge>}</h2>
          {a.reason && <p className="muted">{String(a.reason)}</p>}
          {a.released_to_patient !== undefined && <p>Released to patient: <strong>{a.released_to_patient ? "yes" : "no"}</strong></p>}
          {Array.isArray(a.chromosomes) && a.chromosomes.length > 0 && (
            <div className="table-wrap"><table><thead><tr><th>Chromosome</th><th>Length (bp)</th><th>Small variants</th></tr></thead>
              <tbody>{a.chromosomes.map((c: Analysis) => <tr key={String(c.name)}><td>{String(c.name)}</td><td>{c.length_bp?.toLocaleString?.() ?? "—"}</td>
                <td>{c.small_variants?.status === "variants_present" ? <Badge tone="info">{c.small_variants.count} reported</Badge> : c.small_variants?.status === "no_variants_reported" ? <span className="muted">none reported</span> : <Badge tone="warn">not assessed</Badge>}</td></tr>)}</tbody></table></div>)}
          {Array.isArray(a.limitations) && a.limitations.length > 0 && <details><summary>Limitations</summary><ul>{a.limitations.map((l: string, j: number) => <li key={j}>{l}</li>)}</ul></details>}
        </div>))}
    </>
  );
}
