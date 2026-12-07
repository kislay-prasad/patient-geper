import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Staff } from "../../services/sessions";
import { orders, patients } from "../../services/staff";
import { lab } from "../../services/lab";
import { activity } from "../../services/admin";
import { ApiError } from "../../services/api-client";
import { useLoad } from "../../components/hooks";
import { Notice, PageHeader, Skeleton } from "../../components/ui";
import { Can, usePermissions } from "../../permissions";
import { formatDateTime } from "../../utils/format";

// Every figure here is a real server-side total from an existing endpoint (the `total` of a page request with
// limit=1, so no rows are transferred). There is no dashboard/aggregate API; anything that cannot be derived from
// a real filter (approval queue, release counts, turnaround time) is intentionally absent.
// Each tile loads independently and is gated by the capability that the backend enforces: a role that is not
// allowed to read a resource gets an explanation for that tile only, never a page-wide error.
function Tile({ label, to, load, hint }: { label: string; to?: string; load: () => Promise<number>; hint?: string }) {
  const r = useLoad(load, []);
  const forbidden = r.errorObj instanceof ApiError && r.errorObj.isForbidden;
  return (
    <div className="card stat" aria-busy={r.loading}>
      {r.loading ? <Skeleton rows={1} /> : forbidden ? <div className="num muted" aria-label="not available">n/a</div>
        : r.error ? <div className="num">—</div> : <div className="num">{r.data}</div>}
      <div className="lbl">{to && !forbidden ? <Link to={to}>{label}</Link> : label}</div>
      {forbidden && <div className="muted small">Not available to your role.</div>}
      {!forbidden && r.error && <div className="small"><span role="alert">{r.error}</span> <button className="link" onClick={r.reload}>Retry</button></div>}
      {hint && !r.error && !forbidden && <div className="muted small">{hint}</div>}
    </div>
  );
}

function RecentActivity() {
  const r = useLoad(() => activity.list({ limit: 8 }), []);
  if (r.loading) return <Skeleton rows={3} />;
  if (r.errorObj instanceof ApiError && r.errorObj.isForbidden) return <p className="muted">Organisation activity is not available to your role.</p>;
  if (r.error) return <p role="alert">{r.error} <button className="link" onClick={r.reload}>Retry</button></p>;
  const items = r.data?.items ?? [];
  if (!items.length) return <p className="muted">No activity recorded yet.</p>;
  return <ul className="plain">{items.map((a) => <li key={a.log_id}><span className="mono">{a.action}</span> <span className="muted">{formatDateTime(a.timestamp)}</span></li>)}</ul>;
}

export function Dashboard() {
  const { user } = Staff.useSession();
  const { can, known, roles } = usePermissions();
  const show = (...c: string[]) => can(...c);
  const tiles: ReactNode[] = [];
  if (show("patient.read")) tiles.push(<Tile key="p" label="Registered patients" to="/hospital/patients" load={async () => (await patients.list({ limit: 1 })).total} />);
  if (show("order.read")) tiles.push(<Tile key="o" label="Orders" to="/hospital/orders" load={async () => (await orders.list({ limit: 1 })).total} />);
  if (show("sample.read")) {
    tiles.push(<Tile key="s" label="Samples" to="/hospital/lab/samples" load={async () => (await lab.samples({ limit: 1 })).total} />);
    tiles.push(<Tile key="qp" label="QC passed" load={async () => (await lab.samples({ qc_status: "passed", limit: 1 })).total} />);
    tiles.push(<Tile key="qf" label="QC failed" to="/hospital/lab/failed" load={async () => (await lab.samples({ qc_status: "failed", limit: 1 })).total} hint="Failed QC is never counted as passed." />);
    tiles.push(<Tile key="qw" label="Awaiting QC" to="/hospital/lab/queue" load={async () => (await lab.samples({ qc_status: "pending", limit: 1 })).total} />);
  }
  return (
    <>
      <PageHeader title="Hospital overview" subtitle="Figures come directly from the clinical API for your organisation." />
      {known && roles.length > 0 && <p className="muted">Signed in as: {roles.join(", ")}</p>}
      {tiles.length ? <div className="cards">{tiles}</div> : <Notice tone="info" title="No overview figures for your role.">Your role has no read access to the resources an overview could count. Use the navigation to reach the areas available to you.</Notice>}
      <Notice tone="info" title="Not shown on purpose.">
        Approval queue, report release counts and turnaround time need a dashboard API that does not exist yet, so they are not shown rather than estimated.
      </Notice>
      <Can any={["admin.staff", "audit.read"]}>
        <div className="card"><h2>Recent organisation activity</h2><RecentActivity /><p><Link to="/hospital/activity">All activity</Link></p></div>
      </Can>
      <div className="card">
        <h2>Quick actions</h2>
        <p>
          <Can any={["patient.register"]}><Link className="btn btn-primary" to="/hospital/patients/register">Register a patient</Link>{" "}</Can>
          <Can any={["patient.read"]}><Link className="btn" to="/hospital/patients">Find a patient</Link>{" "}</Can>
          <Can any={["sample.read"]}><Link className="btn" to="/hospital/lab/queue">Laboratory queue</Link></Can>
        </p>
        {user && <p className="muted">Organisation <span className="mono">{user.org_id}</span>. The organisation is set by the server from your session.</p>}
      </div>
    </>
  );
}
