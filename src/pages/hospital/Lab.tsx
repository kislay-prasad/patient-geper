import { useState, type FormEvent } from "react";
import { Link, NavLink, useNavigate, useParams } from "react-router-dom";
import { lab, QC_VERDICTS, SAMPLE_TYPES } from "../../services/lab";
import { orders } from "../../services/staff";
import { errorMessage } from "../../services/api-client";
import { useLoad, useSubmit } from "../../components/hooks";
import { Can, usePermissions } from "../../permissions";
import { Badge, ConfirmDialog, Empty, ErrorBanner, Field, Notice, PageHeader, Pagination, Skeleton, Tabs } from "../../components/ui";
import { formatDateTime } from "../../utils/format";
import type { SampleView } from "../../types/api";

const tab = ({ isActive }: { isActive: boolean }) => (isActive ? "active" : undefined);
export function LabTabs() {
  return <Tabs label="Laboratory sections">
    <NavLink end to="/hospital/lab" className={tab}>Overview</NavLink><NavLink to="/hospital/lab/queue" className={tab}>Incoming orders</NavLink>
    <NavLink to="/hospital/lab/samples" className={tab}>Samples</NavLink><NavLink to="/hospital/lab/failed" className={tab}>Failed QC</NavLink></Tabs>;
}

/** QC is never rendered as a plain success: failed is red with an icon and words; pending is neutral. */
export function QcBadge({ status }: { status: string | null }) {
  if (status === "passed") return <Badge tone="good">✓ QC passed</Badge>;
  if (status === "failed") return <Badge tone="bad">✕ QC failed</Badge>;
  if (status === "pending" || status === null) return <Badge tone="neutral">Awaiting QC</Badge>;
  return <Badge tone="info">{status}</Badge>;
}

export function LabOverview() {
  const pending = useLoad(() => lab.samples({ qc_status: "pending", limit: 1 }), []);
  const passed = useLoad(() => lab.samples({ qc_status: "passed", limit: 1 }), []);
  const failed = useLoad(() => lab.samples({ qc_status: "failed", limit: 1 }), []);
  const all = [pending, passed, failed];
  const err = all.find((x) => x.error)?.error;
  return (
    <>
      <PageHeader title="Laboratory" subtitle="Sample receipt and quality control." />
      <LabTabs />
      {err ? <ErrorBanner message={err} onRetry={() => all.forEach((x) => x.reload())} /> : all.some((x) => x.loading) ? <Skeleton rows={2} /> : (
        <div className="cards">
          <div className="card stat"><div className="num">{pending.data?.total}</div><div className="lbl">Samples awaiting QC</div></div>
          <div className="card stat"><div className="num">{passed.data?.total}</div><div className="lbl">QC passed</div></div>
          <Link to="/hospital/lab/failed" className="card stat" style={{ borderColor: "#e5a3a6", textDecoration: "none", color: "inherit" }}><div className="num" style={{ color: "var(--bad)" }}>{failed.data?.total}</div><div className="lbl">QC failed — review</div></Link>
        </div>)}
      <Notice tone="info">Counts are totals of this organisation's samples by their recorded QC status. The platform has no sample-rejection record and keeps no QC history beyond the latest verdict.</Notice>
    </>
  );
}

const PAGE = 200;
/** Orders that have been placed, are not cancelled and have no sample yet — derived on the client from the two real lists. */
export function IncomingOrders() {
  const ords = useLoad(() => orders.list({ limit: PAGE }), []);
  const smp = useLoad(() => lab.samples({ limit: PAGE }), []);
  const [accession, setAccession] = useState<string | null>(null);
  const sampled = new Set((smp.data?.items ?? []).map((s) => s.order_id));
  const waiting = (ords.data?.items ?? []).filter((o) => o.placed_at && !o.cancelled_at && !sampled.has(o.order_id));
  const truncated = (ords.data && ords.data.total > PAGE) || (smp.data && smp.data.total > PAGE);
  const loading = ords.loading || smp.loading; const error = ords.error ?? smp.error;
  return (
    <>
      <PageHeader title="Incoming orders" subtitle="Placed orders with no sample recorded yet." />
      <LabTabs />
      {truncated && <Notice tone="warn" title="Showing the most recent 200 orders and samples only.">Older orders may be missing from this derived list.</Notice>}
      {error ? <ErrorBanner message={error} onRetry={() => { ords.reload(); smp.reload(); }} /> : loading ? <Skeleton /> : !waiting.length ? <Empty title="No orders are waiting for a sample" /> : (
        <div className="table-wrap"><table><thead><tr><th>Order</th><th>Priority</th><th>Placed</th><th><span className="sr-only">Action</span></th></tr></thead>
          <tbody>{waiting.map((o) => <tr key={o.order_id}><td><code>{o.order_id}</code></td><td><Badge tone={o.priority === "urgent" ? "bad" : "neutral"}>{o.priority}</Badge></td><td>{formatDateTime(o.placed_at!)}</td>
            <td><Can any={["sample.accession"]}><button className="btn btn-sm btn-primary" onClick={() => setAccession(o.order_id)}>Record sample</button></Can></td></tr>)}</tbody></table></div>)}
      {accession && <AccessionDialog orderId={accession} onClose={() => setAccession(null)} onDone={() => { setAccession(null); ords.reload(); smp.reload(); }} />}
    </>
  );
}

function AccessionDialog({ orderId, onClose, onDone }: { orderId: string; onClose: () => void; onDone: () => void }) {
  const nav = useNavigate();
  const [type, setType] = useState<string>("blood"); const [cond, setCond] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const { busy, run } = useSubmit();
  const go = () => void run(async () => {
    setErr(null);
    try { const r = await lab.accession(orderId, { sample_type: type, ...(cond.trim() ? { condition_on_receipt: cond.trim() } : {}) }); onDone(); nav(`/hospital/lab/samples/${r.sample_id}`); }
    catch (e) { setErr(errorMessage(e, "Only Lab technicians can record samples.")); }
  });
  return (
    <ConfirmDialog title="Record sample receipt" confirmLabel="Record sample" busy={busy} error={err} onConfirm={go} onCancel={onClose}>
      <p className="muted">Order <code>{orderId}</code></p>
      <Field label="Sample type" htmlFor="st"><select id="st" value={type} onChange={(e) => setType(e.target.value)}>{SAMPLE_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
      <Field label="Condition on receipt" htmlFor="sc" hint="Optional. Note any damage, leakage, low volume or hemolysis."><input id="sc" value={cond} onChange={(e) => setCond(e.target.value)} maxLength={500} /></Field>
    </ConfirmDialog>
  );
}

export function SampleList({ failedOnly = false }: { failedOnly?: boolean }) {
  const [qc, setQc] = useState(failedOnly ? "failed" : "");
  const [offset, setOffset] = useState(0);
  const status = failedOnly ? "failed" : qc;
  const res = useLoad((signal) => lab.samples({ qc_status: status || undefined, limit: 25, offset }, signal), [status, offset]);
  return (
    <>
      <PageHeader title={failedOnly ? "Failed QC" : "Samples"} subtitle={failedOnly ? "Samples whose latest QC verdict is failed." : "All samples, newest first."} />
      <LabTabs />
      {failedOnly && <Notice tone="danger" title="These samples did not pass QC.">They must not be treated as successful. Follow your laboratory's procedure for failed samples; the platform records the verdict and reason only.</Notice>}
      {!failedOnly && <div className="toolbar"><Field label="QC status" htmlFor="qs"><select id="qs" value={qc} onChange={(e) => { setQc(e.target.value); setOffset(0); }}><option value="">All</option><option value="pending">Awaiting QC</option><option value="passed">Passed</option><option value="failed">Failed</option></select></Field></div>}
      {res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> : res.loading ? <Skeleton /> : !res.data?.items.length ? <Empty title={failedOnly ? "No failed samples" : "No samples"} /> : (
        <><div className="table-wrap"><table><thead><tr><th>Sample</th><th>Order</th><th>Type</th><th>Received</th><th>QC</th><th>QC recorded</th></tr></thead>
          <tbody>{res.data.items.map((s: SampleView) => <tr key={s.sample_id}><td><Link to={`/hospital/lab/samples/${s.sample_id}`}><code>{s.sample_id}</code></Link></td><td><code>{s.order_id}</code></td><td>{s.type}</td><td>{s.received_at ? formatDateTime(s.received_at) : "—"}</td><td><QcBadge status={s.qc_status} /></td><td>{s.qc_recorded_at ? formatDateTime(s.qc_recorded_at) : "—"}</td></tr>)}</tbody></table></div>
          <Pagination total={res.data.total} limit={res.data.limit} offset={res.data.offset} onChange={setOffset} /></>)}
    </>
  );
}

export function SampleDetail() {
  const { sampleId = "" } = useParams();
  const res = useLoad(() => lab.sample(sampleId), [sampleId]);
  const { can } = usePermissions();
  const [verdict, setVerdict] = useState<string>("passed"); const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const { busy, run } = useSubmit();
  const s = res.data;
  const submit = (e: FormEvent) => { e.preventDefault(); setErr(null); setConfirm(true); };
  const record = () => void run(async () => {
    try { await lab.recordQc(sampleId, { qc_status: verdict, ...(reason.trim() ? { qc_reason: reason.trim() } : {}) }); setConfirm(false); setMsg(`QC recorded: ${verdict}.`); setReason(""); res.reload(); }
    catch (e) { setErr(errorMessage(e, "Only Lab technicians can record QC.")); }
  });
  const hasVerdict = s?.qc_status === "passed" || s?.qc_status === "failed";
  return (
    <>
      <PageHeader title="Sample" subtitle={sampleId} actions={<Link className="btn" to="/hospital/lab/samples">All samples</Link>} />
      {msg && <Notice tone="success">{msg}</Notice>}
      {res.loading ? <Skeleton rows={3} /> : res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> : s && (
        <>
          {s.qc_status === "failed" && <Notice tone="danger" title="QC failed."> This sample did not pass quality control{s.qc_reason ? `: ${s.qc_reason}` : "."}</Notice>}
          <div className="card"><dl className="dl">
            <dt>Order</dt><dd><code>{s.order_id}</code></dd><dt>Type</dt><dd>{s.type}</dd><dt>Received</dt><dd>{s.received_at ? formatDateTime(s.received_at) : "—"}</dd>
            <dt>Condition on receipt</dt><dd>{s.condition_on_receipt ?? "—"}</dd><dt>QC</dt><dd><QcBadge status={s.qc_status} /></dd>
            <dt>QC recorded</dt><dd>{s.qc_recorded_at ? formatDateTime(s.qc_recorded_at) : "—"}</dd>{s.qc_reason !== null && <><dt>QC reason</dt><dd>{s.qc_reason}</dd></>}</dl></div>
          {can("qc.record") && (
            <form className="card form-narrow" onSubmit={submit}><h2>{hasVerdict ? "Replace QC verdict" : "Record QC verdict"}</h2>
              {hasVerdict && <Notice tone="warn">A verdict is already recorded. Recording again <strong>overwrites</strong> it and the platform does not keep the earlier verdict.</Notice>}
              <Field label="Verdict" htmlFor="qv"><select id="qv" value={verdict} onChange={(e) => setVerdict(e.target.value)}>{QC_VERDICTS.map((v) => <option key={v} value={v}>{v}</option>)}</select></Field>
              <Field label={verdict === "failed" ? "Reason (required for a failure)" : "Reason (optional)"} htmlFor="qr"><input id="qr" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></Field>
              <button className={`btn ${verdict === "failed" ? "btn-danger" : "btn-primary"}`} disabled={busy || (verdict === "failed" && !reason.trim())}>Record QC…</button>
            </form>)}
          {confirm && <ConfirmDialog title={`Record QC ${verdict}?`} danger={verdict === "failed"} confirmLabel={`Record ${verdict}`} busy={busy} error={err} onConfirm={record} onCancel={() => setConfirm(false)}>
            <p>Sample <code>{sampleId}</code> will be marked <strong>{verdict}</strong>.{hasVerdict && " This replaces the existing verdict."}</p></ConfirmDialog>}
        </>)}
    </>
  );
}
