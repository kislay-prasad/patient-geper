import { Link } from "react-router-dom";
import { Staff } from "../../services/sessions";
import { orders, patients } from "../../services/staff";
import { useLoad } from "../../components/hooks";
import { ErrorBanner, Notice, PageHeader, Skeleton } from "../../components/ui";

// There is no consolidated dashboard API. Only two figures can be derived honestly from
// existing endpoints: the `total` of GET /clinic/patients and of GET /clinic/orders
// (limit=1 so no rows are transferred). Anything else (QC queues, approvals, releases)
// has no confirmed contract and is deliberately not shown.
export function Dashboard() {
  const { user } = Staff.useSession();
  const pts = useLoad(() => patients.list({ limit: 1 }), []);
  const ords = useLoad(() => orders.list({ limit: 1 }), []);
  return (
    <>
      <PageHeader title="Hospital overview" subtitle="Figures come directly from the clinical API." />
      {(pts.error || ords.error) && <ErrorBanner message={pts.error ?? ords.error ?? ""} onRetry={() => { pts.reload(); ords.reload(); }} />}
      {pts.loading || ords.loading ? <Skeleton rows={2} /> : (
        <div className="cards">
          <div className="card stat"><div className="num">{pts.data?.total ?? "—"}</div><div className="lbl">Registered patients</div></div>
          <div className="card stat"><div className="num">{ords.data?.total ?? "—"}</div><div className="lbl">Orders</div></div>
        </div>
      )}
      <Notice tone="info" title="More metrics coming.">
        Queue, QC, review and release counts need a dashboard API that does not exist yet, so they are not shown rather than estimated.
      </Notice>
      <div className="card">
        <h2>Quick actions</h2>
        <p><Link className="btn btn-primary" to="/hospital/patients/register">Register a patient</Link>{" "}
          <Link className="btn" to="/hospital/patients">Find a patient</Link></p>
        {user && <p className="muted">Signed in to organisation <span className="mono">{user.org_id}</span>. The organisation is set by the server from your session.</p>}
      </div>
    </>
  );
}
