import { useState, type FormEvent } from "react";
import { Notice } from "../../components/common/ui";
import { ApiError, errorMessage } from "../../services/api-client";
import { auth } from "../../services/auth";
import { useSession } from "./session";

export const MIN_PASSWORD_LENGTH = 12;

/** The server's password rules name the rule that was broken and never contain a password, so they are shown as written. */
export function passwordErrorText(e: unknown): string {
  if (e instanceof ApiError && e.status === 400) return e.detail;
  if (e instanceof ApiError && e.status === 401) return "Your current password was not accepted. If this keeps happening, sign in again or contact your hospital.";
  return errorMessage(e);
}

export function PasswordForm() {
  const { end, refresh } = useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!current || !next) return setError("Enter your current password and a new one.");
    if ([...next].length < MIN_PASSWORD_LENGTH) return setError(`Your new password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
    if (next !== again) return setError("The two new passwords do not match.");
    setBusy(true);
    setError(null);
    try {
      await auth.changePassword(current, next);
      end("password_changed");
    } catch (err) {
      setError(passwordErrorText(err));
      // a 401 may mean the session itself is gone: find out
      if (err instanceof ApiError && err.status === 401) await refresh();
      setBusy(false);
    }
  };

  const field = (id: string, label: string, value: string, set: (v: string) => void, autoComplete: string, hint?: string) => (
    <>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="password" value={value} autoComplete={autoComplete} maxLength={1024} required aria-invalid={error !== null && !value ? true : undefined} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(e) => set(e.target.value)} />
      {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
    </>
  );

  return (
    <form onSubmit={submit} noValidate>
      {error && <Notice tone="danger">{error}</Notice>}
      {field("current-password", "Current password", current, setCurrent, "current-password")}
      {field("new-password", "New password", next, setNext, "new-password", `At least ${MIN_PASSWORD_LENGTH} characters. Common passwords are not accepted.`)}
      {field("repeat-password", "Repeat new password", again, setAgain, "new-password")}
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Change password"}</button>
    </form>
  );
}
