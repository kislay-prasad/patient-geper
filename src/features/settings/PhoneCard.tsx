import { useEffect, useState, type FormEvent } from "react";
import { Card, Notice } from "../../components/common/ui";
import { ApiError, errorMessage } from "../../services/api-client";
import { phone as phoneApi, type PhoneStatus } from "../../services/phone";

export const BAD_NUMBER = "Enter the number with its country code, for example +91 98765 43210.";
export const WRONG_PHONE_CODE = "That code isn't right. Check the text message and try again.";
export const EXPIRED_PHONE_CODE = "That code is no longer valid. Ask for a new one.";
export const UNSENT_PHONE_CODE = "We couldn't send the text message. Wait a few minutes and try again.";

/**
 * A mobile number for sign-in codes. Shown only where the hospital's text-message service is switched on, so a portal
 * without one never offers something that cannot work. Until a code texted to the number comes back, nothing is saved.
 */
export function PhoneCard() {
  const [status, setStatus] = useState<PhoneStatus | null>(null);
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    phoneApi.status().then((s) => { if (!gone) { setStatus(s); setSentTo(s.code_sent_to); } }).catch(() => {}); // no service: no card
    return () => { gone = true; };
  }, []);

  if (!status || !status.available) return null;

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try { await work(); } catch (err) { setError(explain(err)); } finally { setBusy(false); }
  };
  const reload = async () => setStatus(await phoneApi.status());

  const ask = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      if (!/^\+?[\d\s().-]{8,24}$/.test(number.trim()) || !number.trim().startsWith("+")) throw new ApiError(400, "invalid_phone");
      setSentTo((await phoneApi.start(number.trim())).code_sent_to);
      setCode("");
    });
  };
  const confirm = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      const digits = code.replace(/\D/g, "");
      if (digits.length !== 6) throw new ApiError(400, "short_code");
      await phoneApi.confirm(digits);
      setSentTo(null); setNumber(""); setCode("");
      await reload();
    });
  };
  const remove = () => run(async () => { await phoneApi.remove(); setSentTo(null); await reload(); });

  return (
    <Card title="Mobile number">
      {error && <Notice tone="danger">{error}</Notice>}
      {status.saved && !sentTo ? (
        <>
          <p>Sign-in codes are texted to {status.saved}. If a text can't be sent, the code is emailed instead.</p>
          <button type="button" className="btn" disabled={busy} onClick={remove}>Remove this number</button>
        </>
      ) : sentTo ? (
        <form onSubmit={confirm} noValidate>
          <p>We texted a 6-digit code to {sentTo}. It works for 10 minutes.</p>
          <label htmlFor="phone-code">Code</label>
          <input id="phone-code" inputMode="numeric" autoComplete="one-time-code" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Checking…" : "Confirm number"}</button>
          <button type="button" className="btn" disabled={busy} onClick={() => { setSentTo(null); setError(null); }}>Use a different number</button>
        </form>
      ) : (
        <form onSubmit={ask} noValidate>
          <p className="muted">Get your sign-in code as a text message instead of an email. We only text the code, never anything about your health.</p>
          <label htmlFor="phone-number">Phone number to text</label>
          <input id="phone-number" type="tel" autoComplete="tel" maxLength={40} placeholder="+91 98765 43210" value={number} onChange={(e) => setNumber(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Sending…" : "Text me a code"}</button>
        </form>
      )}
    </Card>
  );
}

function explain(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.detail === "invalid_phone" || err.detail === "short_code") return err.detail === "short_code" ? "Enter the 6-digit code from the text message." : BAD_NUMBER;
    if (err.status === 401) return WRONG_PHONE_CODE;
    if (err.detail === "code_expired") return EXPIRED_PHONE_CODE;
    if (err.status === 503 || err.status === 429) return UNSENT_PHONE_CODE;
  }
  return errorMessage(err);
}
