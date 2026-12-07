import { useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { adminUsers, directory, invitations } from "../../services/admin";
import { errorMessage } from "../../services/api-client";
import { useDebounced, useLoad, useSubmit } from "../../components/hooks";
import { Badge, ConfirmDialog, Empty, ErrorBanner, Field, Notice, OneTimeSecret, PageHeader, Pagination, Skeleton, Tabs, TotpField } from "../../components/ui";
import { ROLES } from "../../permissions";
import { formatDateTime } from "../../utils/format";
import { NavLink } from "react-router-dom";

const ASSIGNABLE = ROLES; // closed vocabulary from the backend (System is machine-only and is not assignable)
const STATE_TONE: Record<string, "good" | "warn" | "bad" | "info" | "neutral"> = {
  active: "good", invited: "info", invitation_expired: "warn", mfa_pending: "warn", locked: "bad", deactivated: "neutral",
};
const tab = ({ isActive }: { isActive: boolean }) => (isActive ? "active" : undefined);

export function StaffTabs() {
  return <Tabs label="Staff sections"><NavLink end to="/hospital/staff" className={tab}>Directory</NavLink><NavLink to="/hospital/staff/invitations" className={tab}>Invitations</NavLink></Tabs>;
}

export function StaffDirectory() {
  const [sp, setSp] = useSearchParams();
  const [text, setText] = useState(sp.get("q") ?? "");
  const q = useDebounced(text.trim());
  const state = sp.get("state") ?? ""; const role = sp.get("role") ?? "";
  const offset = Number(sp.get("offset") ?? 0) || 0;
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); if (k !== "offset") n.delete("offset"); setSp(n, { replace: true }); };
  const eq = q.length >= 2 ? q : undefined;
  const res = useLoad(() => directory.list({ q: eq, state: state || undefined, role: role || undefined, limit: 25, offset }), [eq, state, role, offset]);
  return (
    <>
      <PageHeader title="Staff" subtitle="Accounts and open invitations in your organisation." actions={<Link className="btn btn-primary" to="/hospital/staff/invitations">Invite staff</Link>} />
      <StaffTabs />
      <div className="toolbar" role="search">
        <Field label="Search name or email" htmlFor="sq"><input id="sq" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="At least 2 characters" /></Field>
        <Field label="State" htmlFor="ss"><select id="ss" value={state} onChange={(e) => set("state", e.target.value)}><option value="">All</option>{Object.keys(STATE_TONE).map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}</select></Field>
        <Field label="Role" htmlFor="sr"><select id="sr" value={role} onChange={(e) => set("role", e.target.value)}><option value="">All</option>{ASSIGNABLE.map((r) => <option key={r}>{r}</option>)}</select></Field>
      </div>
      {res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> : res.loading ? <Skeleton /> : !res.data?.items.length ? <Empty title="No staff match" /> : (
        <>
          <div className="table-wrap"><table>
            <thead><tr><th>Name / email</th><th>State</th><th>Roles</th><th>Created</th><th><span className="sr-only">Open</span></th></tr></thead>
            <tbody>{res.data.items.map((e) => (
              <tr key={`${e.kind}-${e.id}`}>
                <td>{e.full_name ?? "—"}<div className="muted">{e.email}</div></td>
                <td><Badge tone={STATE_TONE[e.state] ?? "neutral"}>{e.state.replace(/_/g, " ")}</Badge>{e.kind === "invitation" && <span className="muted"> invitation</span>}{e.password_reset_pending && <> <Badge tone="warn">reset pending</Badge></>}</td>
                <td>{e.roles.length ? e.roles.join(", ") : <span className="muted">none</span>}</td>
                <td>{formatDateTime(e.created_at)}</td>
                <td>{e.kind !== "invitation" && <Link to={`/hospital/staff/${e.id}`}>Open</Link>}</td>
              </tr>))}</tbody></table></div>
          <Pagination total={res.data.total} limit={res.data.limit} offset={res.data.offset} onChange={(o) => set("offset", o ? String(o) : "")} />
        </>)}
    </>
  );
}

export function StaffProfile() {
  const { userId = "" } = useParams();
  const res = useLoad(() => adminUsers.get(userId), [userId]);
  const [grant, setGrant] = useState({ role: "Orderer", basis: "", totp: "" });
  const [confirm, setConfirm] = useState<null | { kind: "revoke"; role: string } | { kind: "disable" | "enable" | "unlock" | "reset" }>(null);
  const [totp, setTotp] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const { busy, run } = useSubmit();
  const p = res.data;
  const done = (text: string) => { setMsg({ tone: "success", text }); setConfirm(null); setTotp(""); res.reload(); };
  const fail = (e: unknown) => setMsg({ tone: "danger", text: errorMessage(e, "Only Administrators can do this.") });

  const doGrant = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    setMsg(null);
    try { await adminUsers.grantRole(userId, { role: grant.role, ...(grant.basis ? { basis: grant.basis } : {}), ...(grant.totp ? { totp_code: grant.totp } : {}) }); setGrant({ ...grant, basis: "", totp: "" }); done(`${grant.role} granted.`); }
    catch (err) { fail(err); }
  }); };
  const act = () => void run(async () => {
    if (!confirm) return; setMsg(null);
    try {
      if (confirm.kind === "revoke") { const r = await adminUsers.revokeRole(userId, confirm.role, totp || undefined); done(`${confirm.role} withdrawn (${r.revoked}).`); }
      else if (confirm.kind === "disable" || confirm.kind === "enable") { await adminUsers.setDisabled(userId, confirm.kind === "disable"); done(confirm.kind === "disable" ? "Account disabled." : "Account re-enabled."); }
      else if (confirm.kind === "unlock") { await adminUsers.unlock(userId); done("Lockout cleared."); }
      else { const inv = await adminUsers.resetInvitation(userId, totp ? { totp_code: totp } : {}); setSecret(inv.activation_token); done("Password-reset invitation issued."); }
    } catch (err) { fail(err); setConfirm(null); }
  });

  return (
    <>
      <PageHeader title={p?.full_name ?? p?.email ?? "Staff member"} subtitle={p?.email} actions={<Link className="btn" to="/hospital/staff">All staff</Link>} />
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {secret && <OneTimeSecret label="Activation token" value={secret} onDismiss={() => setSecret(null)} />}
      {res.loading ? <Skeleton rows={4} /> : res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> : p && (
        <>
          <div className="card"><dl className="dl">
            <dt>Status</dt><dd>{p.disabled ? <Badge tone="bad">Disabled</Badge> : <Badge tone="good">Active</Badge>} {p.locked_until && <Badge tone="warn">Locked until {formatDateTime(p.locked_until)}</Badge>}</dd>
            <dt>Second factor</dt><dd>{p.mfa_enrolled ? "Enrolled" : <Badge tone="warn">Not enrolled</Badge>}</dd>
            <dt>Registration no.</dt><dd>{p.registration_number ?? "—"}</dd><dt>Hospital</dt><dd>{p.hospital ?? "—"}</dd>
            <dt>Password changed</dt><dd>{formatDateTime(p.password_changed_at)}</dd><dt>Created</dt><dd>{formatDateTime(p.created_at)}</dd>
          </dl>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
            <button className="btn" onClick={() => setConfirm({ kind: "reset" })}>Issue password-reset invitation</button>
            <button className="btn" onClick={() => setConfirm({ kind: "unlock" })}>Clear lockout</button>
            {p.disabled ? <button className="btn" onClick={() => setConfirm({ kind: "enable" })}>Re-enable</button> : <button className="btn btn-danger" onClick={() => setConfirm({ kind: "disable" })}>Disable account</button>}
          </div></div>
          <div className="card"><h2>Roles</h2>
            {p.roles.length === 0 ? <p className="muted">No active roles.</p> : (
              <div className="table-wrap"><table><thead><tr><th>Role</th><th>Assigned</th><th>Basis</th><th><span className="sr-only">Action</span></th></tr></thead>
                <tbody>{p.roles.map((r) => <tr key={r.role + r.assigned_at}><td>{r.role}</td><td>{formatDateTime(r.assigned_at)}</td><td>{r.basis ?? "—"}</td><td><button className="btn btn-sm btn-danger" onClick={() => setConfirm({ kind: "revoke", role: r.role })}>Withdraw</button></td></tr>)}</tbody></table></div>)}
          </div>
          <form className="card form-narrow" onSubmit={doGrant}><h2>Grant a role</h2>
            <Field label="Role" htmlFor="gr"><select id="gr" value={grant.role} onChange={(e) => setGrant({ ...grant, role: e.target.value })}>{ASSIGNABLE.map((r) => <option key={r}>{r}</option>)}</select></Field>
            {grant.role === "Approver" && <Field label="Basis for approver qualification" htmlFor="gb" hint="Required; recorded with the assignment."><input id="gb" value={grant.basis} onChange={(e) => setGrant({ ...grant, basis: e.target.value })} /></Field>}
            {(grant.role === "Approver" || grant.role === "Administrator") && <TotpField id="gt" required value={grant.totp} onChange={(v) => setGrant({ ...grant, totp: v })} />}
            <button className="btn btn-primary" disabled={busy || (grant.role === "Approver" && !grant.basis)}>Grant role</button>
          </form>
        </>)}
      {confirm && (
        <ConfirmDialog title="Please confirm" busy={busy} danger={confirm.kind === "disable" || confirm.kind === "revoke"} confirmLabel="Confirm" onConfirm={act} onCancel={() => setConfirm(null)}>
          <p>{confirm.kind === "revoke" ? `Withdraw the ${confirm.role} role?` : confirm.kind === "disable" ? "Disable this account? Their sessions end." : confirm.kind === "enable" ? "Re-enable this account?" : confirm.kind === "unlock" ? "Clear this account's lockout?" : "Issue a password-reset invitation? The person sets a new password with the token you hand over."}</p>
          {(confirm.kind === "reset" || (confirm.kind === "revoke" && confirm.role === "Administrator")) && <TotpField id="ct" value={totp} onChange={setTotp} />}
        </ConfirmDialog>)}
    </>
  );
}

export function Invitations() {
  const [status, setStatus] = useState("");
  const [offset, setOffset] = useState(0);
  const res = useLoad(() => invitations.list({ status: status || undefined, limit: 25, offset }), [status, offset]);
  const [form, setForm] = useState({ email: "", roles: [] as string[], basis: "", totp: "" });
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [revoke, setRevoke] = useState<string | null>(null);
  const { busy, run } = useSubmit();
  const sensitive = form.roles.includes("Approver") || form.roles.includes("Administrator");
  const toggle = (r: string) => setForm((f) => ({ ...f, roles: f.roles.includes(r) ? f.roles.filter((x) => x !== r) : [...f.roles, r] }));

  const create = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    setMsg(null);
    try {
      const inv = await invitations.create({ email: form.email.trim(), roles: form.roles, ...(form.roles.includes("Approver") ? { approver_basis: form.basis } : {}), ...(form.totp ? { totp_code: form.totp } : {}) });
      setSecret(inv.activation_token); setForm({ email: "", roles: [], basis: "", totp: "" }); setMsg({ tone: "success", text: `Invitation created for ${inv.email}.` }); res.reload();
    } catch (err) { setMsg({ tone: "danger", text: errorMessage(err, "Only Administrators can invite staff.") }); }
  }); };
  const doRevoke = () => void run(async () => {
    if (!revoke) return;
    try { await invitations.revoke(revoke); setRevoke(null); setMsg({ tone: "success", text: "Invitation revoked." }); res.reload(); } catch (err) { setMsg({ tone: "danger", text: errorMessage(err) }); setRevoke(null); }
  });
  const resend = (invId: string) => void run(async () => {
    try { const i = await invitations.resend(invId, sensitive && form.totp ? { totp_code: form.totp } : {}); setSecret(i.activation_token); setMsg({ tone: "success", text: "Invitation re-issued with a new token." }); res.reload(); }
    catch (err) { setMsg({ tone: "danger", text: errorMessage(err) }); }
  });

  return (
    <>
      <PageHeader title="Staff invitations" />
      <StaffTabs />
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {secret && <OneTimeSecret label="Activation token" value={secret} onDismiss={() => setSecret(null)} />}
      <form className="card form-narrow" onSubmit={create}><h2>Invite a member of staff</h2>
        <Field label="Email" htmlFor="ie"><input id="ie" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <fieldset style={{ border: 0, padding: 0, margin: "0 0 14px" }}><legend style={{ fontWeight: 600 }}>Proposed roles</legend>
          {ASSIGNABLE.map((r) => <label key={r} style={{ display: "block", fontWeight: 400 }}><input type="checkbox" checked={form.roles.includes(r)} onChange={() => toggle(r)} /> {r}</label>)}
        </fieldset>
        {form.roles.includes("Approver") && <Field label="Basis for approver qualification" htmlFor="ib"><input id="ib" value={form.basis} onChange={(e) => setForm({ ...form, basis: e.target.value })} /></Field>}
        {sensitive && <TotpField id="it" required value={form.totp} onChange={(v) => setForm({ ...form, totp: v })} />}
        <button className="btn btn-primary" disabled={busy || !form.email || !form.roles.length}>Create invitation</button>
      </form>
      <div className="toolbar"><Field label="Status" htmlFor="is"><select id="is" value={status} onChange={(e) => { setStatus(e.target.value); setOffset(0); }}><option value="">All</option>{["pending", "expired", "accepted", "revoked"].map((s) => <option key={s}>{s}</option>)}</select></Field></div>
      {res.error ? <ErrorBanner message={res.error} onRetry={res.reload} /> : res.loading ? <Skeleton /> : !res.data?.items.length ? <Empty title="No invitations" /> : (
        <><div className="table-wrap"><table><thead><tr><th>Email</th><th>Purpose</th><th>Roles</th><th>Status</th><th>Expires</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{res.data.items.map((i) => (
            <tr key={i.invitation_id}><td>{i.email}</td><td>{i.purpose.replace(/_/g, " ")}</td><td>{i.roles.join(", ") || "—"}</td><td><Badge tone={i.status === "pending" ? "info" : i.status === "accepted" ? "good" : "neutral"}>{i.status}</Badge></td><td>{formatDateTime(i.expires_at)}</td>
              <td>{i.status === "pending" && <><button className="btn btn-sm" disabled={busy} onClick={() => resend(i.invitation_id)}>Resend</button> <button className="btn btn-sm btn-danger" onClick={() => setRevoke(i.invitation_id)}>Revoke</button></>}</td></tr>))}</tbody></table></div>
          <Pagination total={res.data.total} limit={res.data.limit} offset={res.data.offset} onChange={setOffset} /></>)}
      {revoke && <ConfirmDialog title="Revoke invitation?" danger confirmLabel="Revoke" busy={busy} onConfirm={doRevoke} onCancel={() => setRevoke(null)}><p>The token stops working immediately.</p></ConfirmDialog>}
    </>
  );
}

