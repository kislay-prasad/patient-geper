import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FINAL_KINDS, review } from "../../services/review";
import { download, errorMessage } from "../../services/api-client";
import { useLoad, useSubmit } from "../../components/hooks";
import { Can, usePermissions } from "../../permissions";
import { Badge, ConfirmDialog, ErrorBanner, Field, Notice, PageHeader, Skeleton } from "../../components/ui";
import { formatDateTime, UUID_RE } from "../../utils/format";

// States defined by the backend schema CHECK: draft, under_review, approved, released, returned.
const STATE: Record<string, { tone: "neutral" | "info" | "good" | "warn" | "bad"; text: string; note: string }> = {
  draft: { tone: "neutral", text: "Draft", note: "Not yet submitted for review. This is not a released report and the patient cannot see it." },
  under_review: { tone: "info", text: "Under review", note: "Submitted and awaiting an Approver. Not released." },
  returned: { tone: "warn", text: "Returned", note: "Sent back with required corrections. Not released." },
  approved: { tone: "info", text: "Approved — not yet released", note: "Signed off but not released to the patient." },
  released: { tone: "good", text: "Released", note: "Released to the patient portal." },
};

/** There is no report-listing endpoint in the backend, so a report is opened by its id. */
export function ReportLookup() {
  const nav = useNavigate();
  const [id, setId] = useState(""); const [err, setErr] = useState<string | undefined>();
  const go = (e: FormEvent) => { e.preventDefault(); if (!UUID_RE.test(id.trim())) { setErr("Enter a report ID (a UUID)."); return; } nav(`/hospital/reports/${id.trim()}`); };
  return (
    <>
      <PageHeader title="Reports" subtitle="Open a report's review and governance record." />
      <Notice tone="info" title="Open by report ID.">The platform has no report list or approval-queue endpoint yet, so reports cannot be browsed. Enter the report ID you were given.</Notice>
      <form className="card form-narrow" onSubmit={go}><Field label="Report ID" htmlFor="rid" error={err}><input id="rid" value={id} onChange={(e) => setId(e.target.value)} spellCheck={false} aria-invalid={!!err} /></Field><button className="btn btn-primary">Open report</button></form>
    </>
  );
}

function Json({ data }: { data: unknown }) {
  return <pre style={{ background: "#f0f4f8", padding: 12, borderRadius: 6, overflow: "auto", maxHeight: 320, fontSize: ".82rem" }}>{JSON.stringify(data, null, 2)}</pre>;
}

export function ReportWorkspace() {
  const { reportId = "" } = useParams();
  const { can } = usePermissions();
  const st = useLoad(() => review.status(reportId), [reportId]);
  const so = useLoad(() => review.signoff(reportId), [reportId]);
  const rev = useLoad(() => review.revision(reportId), [reportId]);
  const hist = useLoad(() => review.history(reportId), [reportId]);
  const fin = useLoad(() => review.finalRecord(reportId), [reportId]);
  const [action, setAction] = useState<null | "submit" | "approve" | "return" | "release">(null);
  const [hash, setHash] = useState(""); const [reason, setReason] = useState(""); const [fix, setFix] = useState("");
  const [msg, setMsg] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const { busy, run } = useSubmit();
  const reload = () => { st.reload(); so.reload(); rev.reload(); hist.reload(); fin.reload(); };
  const r = st.data; const info = r ? STATE[r.state] : undefined;

  const doAction = () => void run(async () => {
    setErr(null);
    try {
      if (action === "submit") await review.submit(reportId);
      if (action === "approve") await review.approve(reportId, hash.trim());
      if (action === "return") await review.returnReport(reportId, { reason: reason.trim(), required_corrections: fix.trim() });
      if (action === "release") await review.release(reportId);
      setMsg(`Done: ${action}.`); setAction(null); setHash(""); setReason(""); setFix(""); reload();
    } catch (e) { setErr(errorMessage(e, "Your role cannot do this, or separation-of-duties rules prevent it.")); }
  });
  const dl = (kind: string) => void download(review.artifactUrl(reportId, kind), `report-${reportId}-${kind}`).catch((e) => setMsg(`Download failed: ${errorMessage(e)}`));

  return (
    <>
      <PageHeader title="Report" subtitle={reportId} actions={<Link className="btn" to="/hospital/reports">Open another</Link>} />
      {msg && <Notice tone="info">{msg}</Notice>}
      {st.loading ? <Skeleton rows={3} /> : st.error ? <ErrorBanner message={st.error} onRetry={reload} /> : r && (
        <>
          <div className="card">
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}><h2 style={{ margin: 0 }}>Status</h2>
              <Badge tone={info?.tone ?? "neutral"}>{info?.text ?? r.state}</Badge>{r.is_retracted && <Badge tone="bad">Retracted</Badge>}</div>
            <p className="muted">{info?.note ?? "State not recognised by this UI; shown as returned by the backend."}</p>
            {r.state !== "released" && <Notice tone="warn">Not released. A draft or in-review interpretation is never visible to the patient.</Notice>}
            {r.is_retracted && <Notice tone="danger" title="Retracted.">This report has been withdrawn and must not be relied on. Retraction is separate from consent withdrawal.</Notice>}
            <dl className="dl"><dt>Report ID</dt><dd><code>{r.report_id}</code></dd><dt>Interpretation</dt><dd><code>{r.interpretation_id}</code></dd><dt>Created</dt><dd>{formatDateTime(r.created_at)}</dd></dl>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
              <Can any={["report.submit"]}>{(r.state === "draft" || r.state === "returned") && <button className="btn" onClick={() => setAction("submit")}>Submit for review</button>}</Can>
              <Can any={["report.approve"]}>{r.state === "under_review" && <button className="btn btn-primary" onClick={() => setAction("approve")}>Approve…</button>}</Can>
              <Can any={["report.return"]}>{r.state === "under_review" && <button className="btn" onClick={() => setAction("return")}>Return for corrections…</button>}</Can>
              <Can any={["report.release"]}>{r.state === "approved" && <button className="btn btn-primary" onClick={() => setAction("release")}>Release to patient…</button>}</Can>
            </div>
          </div>
          <div className="card"><h2>Sign-off</h2>
            {so.loading ? <Skeleton rows={2} /> : so.error ? <ErrorBanner message={so.error} /> : so.data && (
              <><dl className="dl"><dt>Approver</dt><dd>{so.data.approver_id ? <code>{so.data.approver_id}</code> : "—"}</dd><dt>Approved</dt><dd>{so.data.approved_at ? formatDateTime(so.data.approved_at) : "—"}</dd><dt>Content hash recorded</dt><dd>{so.data.has_content_hash ? "Yes" : "No"}</dd></dl>
                {so.data.claims.length > 0 && <div className="table-wrap"><table><thead><tr><th>Claim</th><th>Actor</th><th>Recorded</th></tr></thead><tbody>{so.data.claims.map((c) => <tr key={c.claim_id}><td>{c.claim_type.replace(/_/g, " ")}</td><td className="mono">{c.actor_id}</td><td>{formatDateTime(c.recorded_at)}</td></tr>)}</tbody></table></div>}</>)}
          </div>
          <div className="card"><h2>Final signed report</h2>
            {fin.loading ? <Skeleton rows={2} /> : fin.error ? <p className="muted">No final report record is available ({fin.error}).</p> : (
              <><Json data={fin.data} />{can("report.read") && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{FINAL_KINDS.map((k) => <button key={k.kind} className="btn btn-sm" onClick={() => dl(k.kind)}>Download {k.label}</button>)}</div>}</>)}
          </div>
          <div className="card"><h2>Review history</h2>{hist.loading ? <Skeleton rows={2} /> : hist.error ? <ErrorBanner message={hist.error} /> : <Json data={hist.data} />}</div>
          <div className="card"><h2>Revision facts</h2>{rev.loading ? <Skeleton rows={2} /> : rev.error ? <ErrorBanner message={rev.error} /> : <Json data={rev.data?.revision} />}</div>
        </>)}
      {action && (
        <ConfirmDialog title={{ submit: "Submit for review?", approve: "Approve this report?", return: "Return for corrections?", release: "Release to the patient?" }[action]} confirmLabel={action[0].toUpperCase() + action.slice(1)} busy={busy} error={err} confirmDisabled={(action === "approve" && !/^[0-9a-f]{64}$/i.test(hash.trim())) || (action === "return" && (!reason.trim() || !fix.trim()))}
          onConfirm={doAction} onCancel={() => { setAction(null); setErr(null); }}>
          {action === "approve" && <><p>Approval binds your sign-off to the exact report document. Paste the document SHA-256 shown by your signing tool.</p><Field label="Document SHA-256" htmlFor="dh"><input id="dh" value={hash} onChange={(e) => setHash(e.target.value)} spellCheck={false} /></Field>{!/^[0-9a-f]{64}$/i.test(hash.trim()) && <p className="field-error">Enter a 64-character hexadecimal hash.</p>}</>}
          {action === "return" && <><Field label="Reason" htmlFor="rr"><input id="rr" value={reason} onChange={(e) => setReason(e.target.value)} /></Field><Field label="Required corrections" htmlFor="rc"><input id="rc" value={fix} onChange={(e) => setFix(e.target.value)} /></Field></>}
          {action === "release" && <p>Once released, the report becomes available to the patient in the portal. The backend records who released it and enforces separation of duties.</p>}
          {action === "submit" && <p>The report moves to under-review for an Approver.</p>}
        </ConfirmDialog>)}
    </>
  );
}
