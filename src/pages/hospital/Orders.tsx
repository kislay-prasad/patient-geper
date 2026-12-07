import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { orderActions, orders } from "../../services/staff";
import { errorMessage } from "../../services/api-client";
import { useLoad, useSubmit } from "../../components/hooks";
import { Can } from "../../permissions";
import { Badge, ConfirmDialog, Empty, ErrorBanner, Field, Notice, PageHeader, Pagination, Skeleton } from "../../components/ui";
import { formatDateTime } from "../../utils/format";
import type { OrderSummary } from "../../types/api";

export const orderState = (o: OrderSummary) => (o.cancelled_at ? <Badge tone="warn">cancelled</Badge> : o.placed_at ? <Badge tone="info">placed</Badge> : <Badge tone="neutral">draft</Badge>);

export function OrdersPage() {
  const [sp, setSp] = useSearchParams();
  const priority = sp.get("priority") ?? ""; const offset = Number(sp.get("offset") ?? 0) || 0;
  const res = useLoad(() => orders.list({ priority: priority || undefined, limit: 25, offset }), [priority, offset]);
  const tests = useLoad(() => orders.tests().catch(() => []), []);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); if (k !== "offset") n.delete("offset"); setSp(n, { replace: true }); };
  return (
    <>
      <PageHeader title="Orders" />
      <div className="toolbar"><Field label="Priority" htmlFor="op"><select id="op" value={priority} onChange={(e) => set("priority", e.target.value)}><option value="">All</option><option>routine</option><option>urgent</option></select></Field></div>
      {res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> : res.loading ? <Skeleton /> : !res.data?.items.length ? <Empty title="No orders" /> : (
        <><div className="table-wrap"><table><thead><tr><th>Order</th><th>Test</th><th>Priority</th><th>Created</th><th>Status</th></tr></thead>
          <tbody>{res.data.items.map((o) => <tr key={o.order_id}><td><Link to={`/hospital/orders/${o.order_id}`}><code>{o.order_id}</code></Link></td><td>{tests.data?.find((t) => t.test_id === o.test_id)?.name ?? <code>{o.test_id}</code>}</td><td><Badge tone={o.priority === "urgent" ? "bad" : "neutral"}>{o.priority}</Badge></td><td>{formatDateTime(o.created_at)}</td><td>{orderState(o)}</td></tr>)}</tbody></table></div>
          <Pagination total={res.data.total} limit={res.data.limit} offset={res.data.offset} onChange={(o) => set("offset", o ? String(o) : "")} /></>)}
    </>
  );
}

export function OrderDetail() {
  const { orderId = "" } = useParams();
  const res = useLoad(() => orderActions.get(orderId), [orderId]);
  const [confirm, setConfirm] = useState<null | "place" | "cancel">(null); const [msg, setMsg] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const { busy, run } = useSubmit();
  const o = res.data;
  const act = () => void run(async () => {
    setErr(null);
    try { if (confirm === "place") await orderActions.place(orderId); else await orderActions.cancel(orderId); setMsg(confirm === "place" ? "Order placed." : "Order cancelled."); setConfirm(null); res.reload(); }
    catch (e) { setErr(errorMessage(e, "You do not have permission to do this.")); }
  });
  return (
    <>
      <PageHeader title="Order" subtitle={orderId} actions={<Link className="btn" to="/hospital/orders">All orders</Link>} />
      {msg && <Notice tone="success">{msg}</Notice>}
      {res.loading ? <Skeleton rows={3} /> : res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> : o && (
        <div className="card"><dl className="dl">
          <dt>Status</dt><dd>{orderState(o)}</dd><dt>Priority</dt><dd>{o.priority}</dd><dt>Patient</dt><dd><Link to={`/hospital/patients/${o.patient_id}`}><code>{o.patient_id}</code></Link></dd>
          <dt>Test</dt><dd><code>{o.test_id}</code></dd><dt>Consent scope</dt><dd>{o.required_scope}</dd>
          {o.clinical_indication !== null && <><dt>Clinical indication</dt><dd>{o.clinical_indication}</dd></>}
          <dt>Created</dt><dd>{formatDateTime(o.created_at)}</dd><dt>Placed</dt><dd>{o.placed_at ? formatDateTime(o.placed_at) : "—"}</dd>{o.cancelled_at && <><dt>Cancelled</dt><dd>{formatDateTime(o.cancelled_at)}</dd></>}</dl>
          <p className="hint">Stored order state: <code>{o.state}</code>. It does not describe laboratory progress.</p>
          <Can any={["order.place", "order.cancel"]}><div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            {!o.placed_at && !o.cancelled_at && <button className="btn btn-primary" onClick={() => setConfirm("place")}>Place order</button>}
            {!o.cancelled_at && <button className="btn btn-danger" onClick={() => setConfirm("cancel")}>Cancel order</button>}</div></Can>
        </div>)}
      {confirm && <ConfirmDialog title={confirm === "place" ? "Place this order?" : "Cancel this order?"} danger={confirm === "cancel"} confirmLabel={confirm === "place" ? "Place order" : "Cancel order"} busy={busy} error={err} onConfirm={act} onCancel={() => { setConfirm(null); setErr(null); }}>
        <p>{confirm === "place" ? "The order is sent to the laboratory." : "The order is cancelled and the patient will see it as cancelled. This cannot be undone."}</p></ConfirmDialog>}
    </>
  );
}
