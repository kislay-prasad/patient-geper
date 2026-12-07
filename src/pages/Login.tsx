import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Staff, Patient } from "../services/sessions";
import { ApiError } from "../services/api-client";
import { staffAuth } from "../services/staff";
import { portal } from "../services/portal";
import { useSubmit } from "../components/hooks";
import { ErrorBanner, Field, Notice, Spinner } from "../components/ui";
import { UUID_RE } from "../utils/format";

export function StaffLogin() {
  const { status, refresh, expired } = Staff.useSession();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [totp, setTotp] = useState(""); const [orgId, setOrgId] = useState("");
  const [orgs, setOrgs] = useState<{ org_id: string; name: string }[] | null>(null);
  const [needsTotp, setNeedsTotp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useSubmit();

  if (status === "loading") return <Spinner />;
  if (status === "authenticated" || status === "password_change_required") return <Navigate to="/hospital/dashboard" replace />;

  const submit = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    setError(null);
    try {
      await staffAuth.login({ email: email.trim(), password, ...(totp ? { totp_code: totp.trim() } : {}), ...(orgId ? { org_id: orgId } : {}) });
      await refresh();
      const from = (loc.state as { from?: string } | null)?.from;
      nav(from && from.startsWith("/hospital") ? from : "/hospital/dashboard", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.isConflict && err.detail === "organisation_choice_required") {
        const list = (err.body as { organisations?: { org_id: string; name: string }[] })?.organisations ?? [];
        setOrgs(list); setOrgId(list[0]?.org_id ?? "");
        setError("Your account belongs to more than one organisation. Choose one to continue.");
      } else if (err instanceof ApiError && err.isForbidden && err.detail === "second_factor_enrolment_required") {
        setError("Your account needs a second factor set up before you can sign in. Ask your Administrator for an enrolment code.");
      } else if (err instanceof ApiError && err.isUnauthorized) {
        setNeedsTotp(true);
        setError("Sign-in failed. Check your email and password (and authenticator code, if your account uses one). Repeated failures lock the account temporarily.");
      } else if (err instanceof ApiError && err.status === 429) {
        setError("Too many sign-in attempts. Please wait a few minutes and try again.");
      } else if (err instanceof ApiError && err.status === 403) {
        setError("Sign-in was refused by the service. If you opened this page from another site, open it directly instead.");
      } else {
        setError("The service could not be reached. Please try again.");
      }
    }
  }); };

  return (
    <div className="login-wrap">
      <div className="card">
        <h1>Hospital sign in</h1>
        <p className="muted">GEPER Clinical Platform — staff access</p>
        {expired && <Notice tone="warn">Your session expired. Please sign in again.</Notice>}
        {error && <ErrorBanner message={error} />}
        <form onSubmit={submit} noValidate>
          <Field label="Work email" htmlFor="email"><input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password" htmlFor="pw"><input id="pw" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          {(needsTotp || totp) && <Field label="Authenticator code" htmlFor="totp" hint="Only if your account uses a second factor."><input id="totp" inputMode="numeric" autoComplete="one-time-code" value={totp} onChange={(e) => setTotp(e.target.value)} /></Field>}
          {orgs && (
            <Field label="Organisation" htmlFor="org">
              <select id="org" value={orgId} onChange={(e) => setOrgId(e.target.value)}>
                {orgs.map((o) => <option key={o.org_id} value={o.org_id}>{o.name}</option>)}
              </select>
            </Field>
          )}
          <button className="btn btn-primary" type="submit" disabled={busy || !email || !password}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="muted" style={{ marginTop: 16 }}>Are you a patient? <a href="/app/portal/login">Go to the patient portal</a></p>
      </div>
    </div>
  );
}

export function PortalLogin() {
  const { status, refresh, expired } = Patient.useSession();
  const nav = useNavigate();
  const navState = (useLocation().state ?? {}) as { passwordChanged?: boolean; logoutUnconfirmed?: boolean };
  useEffect(() => { const prev = document.title; document.title = "Sign in – GEPER Patient Portal"; return () => { document.title = prev; }; }, []);
  const [orgId, setOrgId] = useState(() => localStorage.getItem("geper.portal.org") ?? "");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [orgErr, setOrgErr] = useState<string | undefined>();
  const { busy, run } = useSubmit();

  if (status === "loading") return <Spinner />;
  if (status === "authenticated" || status === "password_change_required") return <Navigate to="/portal/dashboard" replace />;

  const submit = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    setError(null); setOrgErr(undefined);
    const org = orgId.trim();
    if (!UUID_RE.test(org)) { setOrgErr("Enter the hospital identifier exactly as given to you (it looks like 1a2b3c4d-…)."); return; }
    try {
      await portal.login({ org_id: org, email: email.trim(), password });
      localStorage.setItem("geper.portal.org", org); // an organisation id is not a secret or patient data
      await refresh();
      nav("/portal/dashboard", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.isUnauthorized) setError("We could not sign you in. Check your details and try again. Too many failed attempts will lock your account for a while, and too many sign-ins left open on other devices can also prevent a new one: sign out there first.");
      else if (err instanceof ApiError && err.status === 429) setError("Too many attempts. Please wait a few minutes and try again.");
      else setError("The service could not be reached. Please try again.");
    }
  }); };

  return (
    <main className="login-wrap">
      <div className="card">
        <h1>Patient portal</h1>
        <p className="muted">Sign in to see your tests and reports.</p>
        {navState.passwordChanged && <Notice tone="success">Your password was changed and you were signed out. Please sign in with your new password.</Notice>}
        {navState.logoutUnconfirmed && <Notice tone="warn" title="Sign-out not confirmed.">We could not reach the service to end your session. It will end by itself after a period of inactivity. If you are on a shared device, sign in and sign out again once the connection is back.</Notice>}
        {expired && <Notice tone="warn">Your session expired. Please sign in again.</Notice>}
        {error && <ErrorBanner message={error} />}
        <form onSubmit={submit} noValidate>
          <Field label="Hospital identifier" htmlFor="org" error={orgErr} hint="Given to you by your hospital with your login details.">
            <input id="org" value={orgId} onChange={(e) => setOrgId(e.target.value)} aria-invalid={!!orgErr} autoComplete="off" spellCheck={false} />
          </Field>
          <Field label="Email" htmlFor="pemail"><input id="pemail" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password" htmlFor="ppw"><input id="ppw" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <button className="btn btn-primary" type="submit" disabled={busy || !email || !password || !orgId}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="muted" style={{ marginTop: 16 }}>Accounts are created by your hospital. If you need access, please contact them.</p>
        <p className="muted"><a href="/app/login">Hospital staff sign in</a></p>
      </div>
    </main>
  );
}
