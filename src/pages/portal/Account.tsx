import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Patient } from "../../services/sessions";
import { portal } from "../../services/portal";
import { ApiError, errorMessage } from "../../services/api-client";
import { useSubmit } from "../../components/hooks";
import { ErrorBanner, Field, Notice, PageHeader } from "../../components/ui";
import { ageFromDob, formatDate, sexLabel } from "../../utils/format";
import { PortalConfirm, SectionCard, Unavailable, usePageTitle } from "./parts";

export function PortalProfile() {
  usePageTitle("My details");
  // The session provider already holds GET /portal/me; no second request.
  const { user: p } = Patient.useSession(); const age = p ? ageFromDob(p.dob) : null;
  return (
    <>
      <PageHeader title="My details" subtitle="The personal details your hospital holds for you." />
      {p && (
        <>
          <SectionCard title="Identity">
            <dl className="pp-dl"><dt>Name</dt><dd>{p.name}</dd><dt>Date of birth</dt><dd>{formatDate(p.dob)}{age !== null && ` (${age} years old)`}</dd><dt>Sex</dt><dd>{sexLabel(p.sex)}</dd></dl>
            <p className="hint">If any of these details are wrong, please contact your hospital. They cannot be changed here.</p>
          </SectionCard>
          <SectionCard title="Contact information">
            <Unavailable title="Not shown">The portal is not sent your address, phone number or email from the hospital's records, so none is displayed here. Contact your hospital to check or update them.</Unavailable>
          </SectionCard>
          <SectionCard title="Account security">
            <ul className="pp-list">
              <li><div className="pp-row"><span>Password</span><Link to="/portal/settings">Change password</Link></div></li>
              <li><div className="pp-row"><span>This sign-in</span><span className="muted">Ends when you sign out. Signing out ends it on the server too.</span></div></li>
            </ul>
          </SectionCard>
        </>)}
    </>
  );
}

export function PortalPrivacy() {
  usePageTitle("Privacy and notifications");
  return (
    <>
      <PageHeader title="Privacy and notifications" subtitle="What you can and cannot manage in the portal today." />
      <SectionCard title="Consent">
        <Unavailable title="Not available in the portal yet">
          Your consent records are held by your hospital. The portal cannot show your consent history or let you withdraw consent, because the hospital system offers those actions to staff only.
          To ask about or withdraw consent, please contact your hospital or clinician.
        </Unavailable>
      </SectionCard>
      <SectionCard title="Notifications">
        <Unavailable title="Not available yet">
          The portal does not send or list notifications. Check <Link to="/portal/tests">My tests</Link> and <Link to="/portal/reports">My reports</Link> for the latest status. Anything important that is already in your records, such as a failed quality check or a withdrawn report, is shown on your <Link to="/portal/dashboard">home page</Link>.
        </Unavailable>
      </SectionCard>
    </>
  );
}

export function PortalSettings() {
  usePageTitle("Settings");
  const { status, clear } = Patient.useSession();
  const nav = useNavigate();
  const required = status === "password_change_required";
  const [cur, setCur] = useState(""); const [next, setNext] = useState(""); const [conf, setConf] = useState("");
  const [mismatch, setMismatch] = useState<string | undefined>(); const [confirming, setConfirming] = useState(false); const [error, setError] = useState<string | null>(null);
  const { busy, run } = useSubmit();
  const ask = (e: FormEvent) => { e.preventDefault(); setError(null); if (next !== conf) { setMismatch("The two new passwords do not match."); return; } setMismatch(undefined); setConfirming(true); };
  const doChange = () => run(async () => {
    try { await portal.changePassword({ current_password: cur, new_password: next }); clear(); nav("/portal/login", { replace: true, state: { passwordChanged: true } }); }
    catch (err) {
      setConfirming(false);
      if (err instanceof ApiError && err.isUnauthorized) setError("The current password is not correct.");
      else if (err instanceof ApiError && err.status === 400) setError(err.detail);
      else setError(errorMessage(err));
    }
  });
  return (
    <>
      <PageHeader title="Settings" subtitle="Keep your account secure." />
      <SectionCard title="Change password">
        {required && <Notice tone="warn" title="Password change required.">You must choose a new password before you can continue.</Notice>}
        {error && <ErrorBanner message={error} />}
        <form onSubmit={ask} className="form-narrow" noValidate>
          <Field label="Current password" htmlFor="cur"><input id="cur" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
          <Field label="New password" htmlFor="new"><input id="new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
          <Field label="Confirm new password" htmlFor="conf" error={mismatch}><input id="conf" type="password" autoComplete="new-password" aria-invalid={!!mismatch} value={conf} onChange={(e) => setConf(e.target.value)} /></Field>
          <p className="hint">After changing your password you will be signed out everywhere and need to sign in again.</p>
          <button className="btn btn-primary" type="submit" disabled={busy || !cur || !next || !conf}>Change password</button>
        </form>
        {confirming && <PortalConfirm title="Change your password?" confirmLabel="Change password" busy={busy} onConfirm={doChange} onCancel={() => setConfirming(false)}>
          You will be signed out and will need to sign in again with the new password.
        </PortalConfirm>}
      </SectionCard>
      <SectionCard title="Signing in">
        <p className="muted">If you cannot sign in, check your details first. After several wrong attempts your account is locked for a while, and having many unfinished sign-ins open can also stop a new one. Sign out when you are finished, especially on shared devices. Your hospital can help if you stay locked out.</p>
      </SectionCard>
    </>
  );
}
