import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { activation } from "../services/staff";
import { Staff } from "../services/sessions";
import { ApiError, errorMessage } from "../services/api-client";
import { useSubmit } from "../components/hooks";
import { ErrorBanner, Field, Notice } from "../components/ui";

type Inspection = { org_name: string; email: string; purpose: string; roles: string[]; expires_at: string };
type Begun = { secret: string; provisioning_uri: string; backup_codes: string[]; ticket: string };

/** Staff activation and password-reset by one-time token. Public page: the token is the credential and is never stored. */
export function Activate() {
  const nav = useNavigate();
  const { refresh } = Staff.useSession();
  const [token, setToken] = useState(() => new URLSearchParams(location.hash.replace(/^#/, "")).get("token") ?? "");
  const [insp, setInsp] = useState<Inspection | null>(null);
  const [pw, setPw] = useState(""); const [name, setName] = useState(""); const [code, setCode] = useState("");
  const [begun, setBegun] = useState<Begun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resetDone, setResetDone] = useState(false);
  const { busy, run } = useSubmit();
  const fail = (e: unknown) => setError(e instanceof ApiError && e.status === 400 && e.detail === "invalid_or_expired_invitation" ? "This invitation is not valid. It may have expired, been used or been revoked." : errorMessage(e));

  const inspect = (e: FormEvent) => { e.preventDefault(); void run(async () => { setError(null); try { setInsp(await activation.inspect(token.trim())); } catch (err) { fail(err); } }); };
  const begin = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    setError(null);
    try {
      if (insp?.purpose === "password_reset") { await activation.resetPassword({ token: token.trim(), new_password: pw }); setResetDone(true); }
      else setBegun(await activation.begin({ token: token.trim(), password: pw, ...(name ? { full_name: name } : {}) }));
    } catch (err) { fail(err); }
  }); };
  const complete = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    setError(null);
    try { await activation.complete({ token: token.trim(), password: pw, ...(name ? { full_name: name } : {}), ticket: begun!.ticket, totp_code: code.trim() }); await refresh(); nav("/hospital/dashboard", { replace: true }); }
    catch (err) { fail(err); }
  }); };

  return (
    <div className="login-wrap"><div className="card">
      <h1>Activate your account</h1>
      {error && <ErrorBanner message={error} />}
      {resetDone ? <><Notice tone="success">Your password has been changed.</Notice><Link className="btn btn-primary" to="/login">Sign in</Link></> :
        !insp ? (
          <form onSubmit={inspect}><Field label="Activation token" htmlFor="tok" hint="From the invitation your Administrator gave you."><input id="tok" value={token} onChange={(e) => setToken(e.target.value)} spellCheck={false} autoComplete="off" /></Field>
            <button className="btn btn-primary" disabled={busy || !token.trim()}>Continue</button></form>
        ) : !begun ? (
          <form onSubmit={begin}>
            <p>{insp.purpose === "password_reset" ? "Set a new password for" : "Join"} <strong>{insp.org_name}</strong> as <strong>{insp.email}</strong>.{insp.roles.length > 0 && <> Proposed roles: {insp.roles.join(", ")}.</>}</p>
            {insp.purpose !== "password_reset" && <Field label="Full name" htmlFor="fn"><input id="fn" value={name} onChange={(e) => setName(e.target.value)} /></Field>}
            <Field label={insp.purpose === "password_reset" ? "New password" : "Choose a password"} htmlFor="apw"><input id="apw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
            <button className="btn btn-primary" disabled={busy || !pw}>{insp.purpose === "password_reset" ? "Set password" : "Continue"}</button>
          </form>
        ) : (
          <form onSubmit={complete}>
            <Notice tone="info" title="Set up your authenticator app.">Add this key to an authenticator app, then enter the 6-digit code it shows.</Notice>
            <p>Key: <code style={{ userSelect: "all" }}>{begun.secret}</code></p>
            <p className="muted">Setup link: <code style={{ userSelect: "all", wordBreak: "break-all" }}>{begun.provisioning_uri}</code></p>
            <details><summary>Backup codes (shown once — store them safely)</summary><ul>{begun.backup_codes.map((c) => <li key={c}><code>{c}</code></li>)}</ul></details>
            <Field label="Authenticator code" htmlFor="ac"><input id="ac" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
            <button className="btn btn-primary" disabled={busy || !code}>Activate account</button>
          </form>)}
    </div></div>
  );
}
