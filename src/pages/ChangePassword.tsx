import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, errorMessage } from "../services/api-client";
import { useSubmit } from "../components/hooks";
import { ErrorBanner, Field, Notice } from "../components/ui";

/** Shared by staff and patient; the caller supplies the realm's own endpoint and where to go afterwards. */
export function ChangePasswordForm({ change, afterTo, onDone, required }: {
  change: (b: { current_password: string; new_password: string }) => Promise<void>;
  afterTo: string; onDone: () => void; required?: boolean;
}) {
  const nav = useNavigate();
  const [cur, setCur] = useState(""); const [next, setNext] = useState(""); const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null); const [mismatch, setMismatch] = useState<string | undefined>();
  const { busy, run } = useSubmit();

  const submit = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    setError(null); setMismatch(undefined);
    if (next !== confirm) { setMismatch("The two new passwords do not match."); return; }
    try {
      await change({ current_password: cur, new_password: next });
      // The backend ends this session on success. Clear local state and ask for a fresh sign-in.
      onDone(); nav(afterTo, { replace: true, state: { passwordChanged: true } });
    } catch (err) {
      if (err instanceof ApiError && err.isUnauthorized) setError("The current password is not correct.");
      else if (err instanceof ApiError && err.status === 400) setError(err.detail); // fixed rule text from the backend
      else setError(errorMessage(err));
    }
  }); };

  return (
    <form onSubmit={submit} className="form-narrow" noValidate>
      {required && <Notice tone="warn" title="Password change required.">You must choose a new password before you can continue.</Notice>}
      {error && <ErrorBanner message={error} />}
      <Field label="Current password" htmlFor="cur"><input id="cur" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
      <Field label="New password" htmlFor="new"><input id="new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
      <Field label="Confirm new password" htmlFor="conf" error={mismatch}><input id="conf" type="password" autoComplete="new-password" aria-invalid={!!mismatch} value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
      <p className="hint">After changing your password you will be signed out and need to sign in again.</p>
      <button className="btn btn-primary" type="submit" disabled={busy || !cur || !next || !confirm}>{busy ? "Saving…" : "Change password"}</button>
    </form>
  );
}
