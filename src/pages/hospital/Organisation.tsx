import { useState, type FormEvent } from "react";
import { organisation } from "../../services/admin";
import { api, errorMessage } from "../../services/api-client";
import { useLoad, useSubmit } from "../../components/hooks";
import { ErrorBanner, Field, Notice, PageHeader, Skeleton, TotpField } from "../../components/ui";
import { formatDateTime } from "../../utils/format";

const EDITABLE = ["city", "region", "postal_code", "country", "phone", "general_email", "external_reference"] as const;
const LABEL: Record<string, string> = { city: "City", region: "Region", postal_code: "Postal code", country: "Country", phone: "Phone", general_email: "General email", external_reference: "External reference" };

export function OrganisationPage() {
  const org = useLoad(() => organisation.get(), []);
  const ret = useLoad(() => organisation.retention().catch((e) => { throw e; }), []);
  const [form, setForm] = useState<Record<string, string>>({});
  const [totp, setTotp] = useState("");
  const [days, setDays] = useState(""); const [daysMinor, setDaysMinor] = useState(""); const [rTotp, setRTotp] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const { busy, run } = useSubmit();
  const o = org.data;

  const save = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    setMsg(null);
    const changed = Object.fromEntries(Object.entries(form).filter(([k, v]) => v !== (((o as unknown as Record<string, string | null>)?.[k]) ?? "")));
    if (!Object.keys(changed).length) { setMsg({ tone: "danger", text: "Nothing has changed." }); return; }
    try { await organisation.patch({ ...changed, ...(totp ? { totp_code: totp } : {}) }); setMsg({ tone: "success", text: "Organisation profile updated." }); setForm({}); setTotp(""); org.reload(); }
    catch (err) { setMsg({ tone: "danger", text: errorMessage(err, "Only Administrators can edit the organisation.") }); }
  }); };
  const saveRetention = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    setMsg(null);
    try {
      await api("/admin/organisation/retention-policy", { method: "PUT", body: { retention_days: Number(days), ...(daysMinor ? { retention_days_minor: Number(daysMinor) } : {}), totp_code: rTotp } });
      setMsg({ tone: "success", text: "Retention policy updated." }); setRTotp(""); ret.reload();
    } catch (err) { setMsg({ tone: "danger", text: errorMessage(err) }); }
  }); };
  const edit = (k: string) => (form[k] ?? ((o as unknown as Record<string, string | null>)?.[k] ?? ""));
  const canEdit = (k: string) => o?.editable?.[k] !== false;

  return (
    <>
      <PageHeader title="Organisation" subtitle="Profile and data-retention settings for your hospital." />
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {org.loading ? <Skeleton rows={4} /> : org.error ? <ErrorBanner message={org.error} onRetry={org.reload} /> : o && (
        <>
          <div className="card"><dl className="dl">
            <dt>Name</dt><dd>{o.name}</dd><dt>Organisation ID</dt><dd><code>{o.org_id}</code></dd>
            {o.org_code && <><dt>Code</dt><dd>{o.org_code}</dd></>}<dt>Status</dt><dd>{o.status ?? (o.disabled ? "disabled" : "active")}</dd><dt>Created</dt><dd>{formatDateTime(o.created_at)}</dd>
            {o.authorised_contact_name && <><dt>Authorised contact</dt><dd>{o.authorised_contact_name} {o.authorised_contact_email}</dd></>}
          </dl>
            <p className="hint" style={{ marginTop: 12 }}>Patients need this identifier (with their email and password) to sign in to the patient portal.</p></div>
          <form className="card form-narrow" onSubmit={save}><h2>Contact details</h2>
            {EDITABLE.filter(canEdit).map((k) => <Field key={k} label={LABEL[k]} htmlFor={`o-${k}`}><input id={`o-${k}`} value={edit(k)} maxLength={500} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field>)}
            <TotpField id="ot" value={totp} onChange={setTotp} />
            <button className="btn btn-primary" disabled={busy}>Save changes</button></form>
        </>)}
      <div className="card"><h2>Retention policy</h2>
        {ret.loading ? <Skeleton rows={2} /> : ret.error ? <ErrorBanner message={ret.error} onRetry={ret.reload} /> : ret.data && (
          <>
            <dl className="dl"><dt>Artefact class</dt><dd>{ret.data.artefact_class}</dd><dt>Effective retention</dt><dd>{ret.data.effective_retention_days} days (minors: {ret.data.effective_retention_days_minor} days)</dd>
              <dt>Allowed range</dt><dd>{ret.data.min_days}–{ret.data.max_days} days (clinical floor {ret.data.floor_days}; minors {ret.data.floor_minor_days})</dd></dl>
            <form className="form-narrow" onSubmit={saveRetention} style={{ marginTop: 14 }}>
              <Field label="Retention (days)" htmlFor="rd"><input id="rd" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
              <Field label="Retention for minors (days, optional)" htmlFor="rdm"><input id="rdm" inputMode="numeric" value={daysMinor} onChange={(e) => setDaysMinor(e.target.value)} /></Field>
              <TotpField id="rt" required value={rTotp} onChange={setRTotp} />
              <button className="btn btn-primary" disabled={busy || !days || !rTotp}>Update retention</button></form></>)}
      </div>
    </>
  );
}
