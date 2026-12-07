import { useState, type FormEvent } from "react";
import { NavLink, Navigate, Outlet, Route, Routes, useLocation, useOutletContext, useParams } from "react-router-dom";
import { adminPatientAccess, consents, orders, patients } from "../../services/staff";
import { errorMessage } from "../../services/api-client";
import { useLoad, useSubmit } from "../../components/hooks";
import { Badge, ConfirmDialog, Empty, ErrorBanner, Field, Notice, PageHeader, Pagination, Skeleton } from "../../components/ui";
import { ageFromDob, formatDate, formatDateTime, sexLabel } from "../../utils/format";
import type { PatientView } from "../../types/api";

type Ctx = { patient: PatientView };
const usePatient = () => useOutletContext<Ctx>().patient;
const tab = ({ isActive }: { isActive: boolean }) => (isActive ? "active" : undefined);

export function PatientShell() {
  const { patientId = "" } = useParams();
  const loc = useLocation();
  const res = useLoad(() => patients.get(patientId), [patientId]);
  if (res.loading) return <Skeleton rows={3} />;
  if (res.error || !res.data) return <><PageHeader title="Patient" /><ErrorBanner message={res.error ?? "Patient not found."} onRetry={res.reload} /></>;
  const p = res.data;
  return (
    <>
      <PageHeader title={p.name} subtitle={`Patient ID ${p.patient_id}`} actions={p.disabled ? <Badge tone="warn">Disabled</Badge> : undefined} />
      {(loc.state as { justRegistered?: boolean } | null)?.justRegistered && (
        <Notice tone="success" title="Patient registered.">The generated patient ID is <code>{p.patient_id}</code>.</Notice>
      )}
      <nav className="tabs" aria-label="Patient sections">
        <NavLink end to="." className={tab}>Overview</NavLink>
        <NavLink to="orders" className={tab}>Orders &amp; tests</NavLink>
        <NavLink to="consent" className={tab}>Consent</NavLink>
        <NavLink to="account" className={tab}>Account access</NavLink>
      </nav>
      <Outlet context={{ patient: p } satisfies Ctx} />
    </>
  );
}

export function PatientRoutes() {
  return (
    <Routes>
      <Route element={<PatientShell />}>
        <Route index element={<Overview />} />
        <Route path="orders" element={<PatientOrders />} />
        <Route path="consent" element={<Consent />} />
        <Route path="account" element={<AccountAccess />} />
        <Route path="*" element={<Navigate to="." replace />} />
      </Route>
    </Routes>
  );
}

function Overview() {
  const p = usePatient();
  const age = ageFromDob(p.dob);
  return (
    <div className="card">
      <dl className="dl">
        <dt>Patient ID</dt><dd><code>{p.patient_id}</code></dd>
        <dt>Full name</dt><dd>{p.name}</dd>
        <dt>Date of birth</dt><dd>{formatDate(p.dob)}{age !== null && ` (${age} years)`}</dd>
        <dt>Sex</dt><dd>{sexLabel(p.sex)}</dd>
        <dt>Registered</dt><dd>{formatDateTime(p.created_at)}</dd>
        <dt>Record status</dt><dd>{p.disabled ? <Badge tone="warn">Disabled</Badge> : <Badge tone="good">Active</Badge>}</dd>
      </dl>
      <p className="hint" style={{ marginTop: 16 }}>Demographic details are read-only: the platform has no patient update endpoint yet.</p>
    </div>
  );
}

const PRIORITY_TONE = (p: string) => (p === "urgent" || p === "stat" ? "bad" : "neutral") as "bad" | "neutral";

function PatientOrders() {
  const p = usePatient();
  const [offset, setOffset] = useState(0);
  const res = useLoad(() => orders.list({ patient_id: p.patient_id, limit: 25, offset }), [p.patient_id, offset]);
  // Test names come from the catalogue endpoint; if it is not permitted we fall back to the test id.
  const tests = useLoad(() => orders.tests().catch(() => []), []);
  const nameOf = (id: string) => tests.data?.find((t) => t.test_id === id)?.name ?? id;
  if (res.loading) return <Skeleton />;
  if (res.error) return <ErrorBanner message={res.error} onRetry={res.reload} />;
  if (!res.data || res.data.items.length === 0) return <Empty title="No orders for this patient" />;
  return (
    <>
      <Notice tone="info">The workflow state below is the order's stored state. It does not show laboratory progress; patients see derived progress stages in their own portal.</Notice>
      <div className="table-wrap"><table>
        <thead><tr><th>Order ID</th><th>Test</th><th>Priority</th><th>Ordered</th><th>Stored state</th><th>Placed</th></tr></thead>
        <tbody>{res.data.items.map((o) => (
          <tr key={o.order_id}>
            <td><code>{o.order_id}</code></td><td>{nameOf(o.test_id)}</td>
            <td><Badge tone={PRIORITY_TONE(o.priority)}>{o.priority}</Badge></td>
            <td>{formatDateTime(o.created_at)}</td>
            <td>{o.cancelled_at ? <Badge tone="warn">cancelled</Badge> : <Badge tone="neutral">{o.state.replace(/_/g, " ")}</Badge>}</td>
            <td>{o.placed_at ? formatDateTime(o.placed_at) : "—"}</td>
          </tr>))}
        </tbody></table></div>
      <Pagination total={res.data.total} limit={res.data.limit} offset={res.data.offset} onChange={setOffset} />
    </>
  );
}

function Consent() {
  const p = usePatient();
  const res = useLoad(() => consents.list(p.patient_id), [p.patient_id]);
  const [scope, setScope] = useState("");
  const [recordConfirm, setRecordConfirm] = useState(false);
  const [withdrawId, setWithdrawId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const { busy, run } = useSubmit();

  const record = (e: FormEvent) => { e.preventDefault(); if (scope.trim()) setRecordConfirm(true); };
  const doRecord = () => void run(async () => {
    setErr(null);
    try { await consents.record(p.patient_id, { scope: scope.trim() }); setScope(""); setRecordConfirm(false); setOk("Consent recorded."); res.reload(); }
    catch (e) { setErr(errorMessage(e, "Only users with the Orderer role can record consent.")); }
  });
  const doWithdraw = () => void run(async () => {
    if (!withdrawId) return; setErr(null);
    try { await consents.withdraw(withdrawId); setWithdrawId(null); setOk("Consent withdrawn. The record is kept in the history."); res.reload(); }
    catch (e) { setErr(errorMessage(e, "Only users with the Orderer role can withdraw consent.")); }
  });
  const tone = (s: string) => (s === "active" ? "good" : s === "withdrawn" ? "warn" : "neutral") as "good" | "warn" | "neutral";

  return (
    <>
      {ok && <Notice tone="success">{ok}</Notice>}
      {res.loading ? <Skeleton rows={3} /> : res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> :
        !res.data || res.data.items.length === 0 ? <Empty title="No consent recorded">Record the patient's consent below.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Purpose / scope</th><th>Status</th><th>Recorded</th><th>Withdrawn</th><th>Superseded by</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{res.data.items.map((c) => (
              <tr key={c.consent_id}>
                <td>{c.scope}<div className="muted mono">{c.consent_id}</div></td>
                <td><Badge tone={tone(c.status)}>{c.status}</Badge></td>
                <td>{formatDateTime(c.recorded_at)}</td><td>{c.withdrawn_at ? formatDateTime(c.withdrawn_at) : "—"}</td>
                <td>{c.superseded_by ? <code>{c.superseded_by}</code> : "—"}</td>
                <td>{c.status === "active" && !c.withdrawn_at && <button className="btn btn-sm btn-danger" onClick={() => { setErr(null); setWithdrawId(c.consent_id); }}>Withdraw</button>}</td>
              </tr>))}
            </tbody></table></div>)}
      <form className="card form-narrow" onSubmit={record} style={{ marginTop: 16 }}>
        <h2>Record consent</h2>
        {err && !recordConfirm && !withdrawId && <ErrorBanner message={err} />}
        <Field label="Consent scope" htmlFor="scope" hint="Exactly as it will be required by test orders.">
          <input id="scope" value={scope} onChange={(e) => setScope(e.target.value)} maxLength={200} />
        </Field>
        <button className="btn btn-primary" type="submit" disabled={!scope.trim()}>Record consent…</button>
      </form>
      {recordConfirm && (
        <ConfirmDialog title="Record consent?" confirmLabel="Record consent" busy={busy} error={err} onConfirm={doRecord} onCancel={() => { setRecordConfirm(false); setErr(null); }}>
          <p>Record consent for <strong>{p.name}</strong> with scope <strong>{scope.trim()}</strong>? This is saved to the audit trail.</p>
        </ConfirmDialog>)}
      {withdrawId && (
        <ConfirmDialog title="Withdraw consent?" danger confirmLabel="Withdraw consent" busy={busy} error={err} onConfirm={doWithdraw} onCancel={() => { setWithdrawId(null); setErr(null); }}>
          <p>This marks the consent as withdrawn. The original record stays in the history. This is not the same as retracting a report.</p>
        </ConfirmDialog>)}
    </>
  );
}

function AccountAccess() {
  const p = usePatient();
  const [email, setEmail] = useState(""); const [pw, setPw] = useState("");
  const [loginId, setLoginId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { busy, run } = useSubmit();
  const create = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    setErr(null);
    try { const r = await adminPatientAccess.createLogin(p.patient_id, { email: email.trim(), password: pw }); setLoginId(r.patient_login_id); setPw(""); setEmail(""); }
    catch (e) { setErr(errorMessage(e, "Only Administrators can create patient logins.")); }
  }); };
  return (
    <>
      <Notice tone="info" title="Portal access is separate from the patient record.">
        The API does not report whether a patient already has a login, so this page cannot show it.
        Creating a second login returns a conflict.
      </Notice>
      {loginId && (
        <Notice tone="success" title="Portal login created.">
          Login ID <code>{loginId}</code>. Keep this ID: it is needed to reset the password, unlock or disable the account, and the API provides no way to look it up afterwards.
          Give the patient their password through a secure channel.
        </Notice>
      )}
      <form className="card form-narrow" onSubmit={create} autoComplete="off">
        <h2>Create portal login</h2>
        {err && <ErrorBanner message={err} />}
        <Field label="Patient's login email" htmlFor="le"><input id="le" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" /></Field>
        <Field label="Initial password" htmlFor="lp" hint="You choose it; it is never displayed again. The patient can change it after signing in."><input id="lp" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
        <button className="btn btn-primary" disabled={busy || !email || !pw}>{busy ? "Creating…" : "Create login"}</button>
      </form>
      <ManageLogin initialId={loginId ?? ""} />
    </>
  );
}

function ManageLogin({ initialId }: { initialId: string }) {
  const [id, setId] = useState(initialId);
  const [newPw, setNewPw] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [confirm, setConfirm] = useState<null | "disable" | "enable" | "reset" | "unlock">(null);
  const { busy, run } = useSubmit();
  const effective = id || initialId;
  const act = () => void run(async () => {
    if (!confirm) return;
    try {
      if (confirm === "disable") await adminPatientAccess.setDisabled(effective.trim(), true);
      if (confirm === "enable") await adminPatientAccess.setDisabled(effective.trim(), false);
      if (confirm === "unlock") await adminPatientAccess.unlock(effective.trim());
      if (confirm === "reset") { await adminPatientAccess.resetPassword(effective.trim(), newPw); setNewPw(""); }
      setMsg({ tone: "success", text: `Done: ${confirm}.` });
    } catch (e) { setMsg({ tone: "danger", text: errorMessage(e, "Only Administrators can manage patient logins.") }); }
    setConfirm(null);
  });
  return (
    <div className="card form-narrow" style={{ marginTop: 16 }}>
      <h2>Manage an existing login</h2>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Field label="Patient login ID" htmlFor="lid"><input id="lid" value={effective} onChange={(e) => setId(e.target.value)} spellCheck={false} /></Field>
      <Field label="New password (for reset only)" htmlFor="np"><input id="np" type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" /></Field>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="btn" disabled={!effective || !newPw} onClick={() => setConfirm("reset")}>Reset password</button>
        <button className="btn" disabled={!effective} onClick={() => setConfirm("unlock")}>Unlock</button>
        <button className="btn btn-danger" disabled={!effective} onClick={() => setConfirm("disable")}>Disable</button>
        <button className="btn" disabled={!effective} onClick={() => setConfirm("enable")}>Re-enable</button>
      </div>
      {confirm && (
        <ConfirmDialog title={`Confirm: ${confirm}`} confirmLabel="Confirm" danger={confirm === "disable"} busy={busy} onConfirm={act} onCancel={() => setConfirm(null)}>
          <p>Apply <strong>{confirm}</strong> to portal login <code>{effective}</code>?{confirm === "disable" && " The patient's active sessions end immediately."}</p>
        </ConfirmDialog>)}
    </div>
  );
}
