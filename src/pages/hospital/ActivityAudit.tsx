import { useState } from "react";
import { activity, audit } from "../../services/admin";
import { useLoad } from "../../components/hooks";
import { Empty, ErrorBanner, Field, Notice, PageHeader, Skeleton } from "../../components/ui";
import { formatDateTime } from "../../utils/format";
import type { ActivityEntry } from "../../types/api";

export function ActivityPage() {
  const [before, setBefore] = useState<number | undefined>();
  const res = useLoad(() => activity.list({ limit: 50, before }), [before]);
  return (
    <>
      <PageHeader title="Administrative activity" subtitle="Invitations, roles, activations, resets and profile changes in your organisation. Newest first." />
      {res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> : res.loading ? <Skeleton /> : !res.data?.items.length ? <Empty title="No activity" /> : (
        <>
          <div className="table-wrap"><table><thead><tr><th>When</th><th>Action</th><th>Resource</th><th>Outcome</th><th>Actor</th></tr></thead>
            <tbody>{res.data.items.map((a: ActivityEntry) => <tr key={a.log_id}><td>{formatDateTime(a.timestamp)}</td><td>{a.action.replace(/_/g, " ")}</td><td>{a.resource_type ?? "—"}{a.resource_id && <div className="mono muted">{a.resource_id}</div>}</td><td>{a.outcome ?? "—"}</td><td>{a.actor_kind}{a.actor_user_id && <div className="mono muted">{a.actor_user_id}</div>}</td></tr>)}</tbody></table></div>
          <div className="pager">{before !== undefined && <button className="btn btn-sm" onClick={() => setBefore(undefined)}>Newest</button>}
            <button className="btn btn-sm" disabled={res.data.next_before == null} onClick={() => setBefore(res.data!.next_before ?? undefined)}>Older</button></div></>)}
    </>
  );
}

export function AuditPage() {
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [action, setAction] = useState("");
  const res = useLoad(() => audit.list({ limit: 100, order, action: action || undefined }), [order, action]);
  return (
    <>
      <PageHeader title="Audit trail" subtitle="Read-only audit records for your organisation (Auditor)." />
      <div className="toolbar">
        <Field label="Order" htmlFor="ao"><select id="ao" value={order} onChange={(e) => setOrder(e.target.value as "asc" | "desc")}><option value="desc">Newest first</option><option value="asc">Oldest first</option></select></Field>
        <Field label="Action (exact)" htmlFor="aa"><input id="aa" value={action} onChange={(e) => setAction(e.target.value.trim())} placeholder="e.g. consent_recorded" /></Field>
      </div>
      <Notice tone="info">Details are shown as the backend returns them; sensitive values are scrubbed server-side.</Notice>
      {res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> : res.loading ? <Skeleton /> : !res.data?.length ? <Empty title="No audit records match" /> : (
        <div className="table-wrap"><table><thead><tr><th>#</th><th>When</th><th>Action</th><th>User</th><th>Details</th></tr></thead>
          <tbody>{res.data.map((a) => <tr key={a.log_id}><td>{a.log_id}</td><td>{formatDateTime(a.timestamp)}</td><td>{a.action}</td><td className="mono">{a.user_id ?? "—"}</td><td><code>{a.details ? JSON.stringify(a.details) : "—"}</code></td></tr>)}</tbody></table></div>)}
    </>
  );
}
