import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, ConfirmDialog, Facts, Gate, PageHeader } from "../../components/common/ui";
import { useLoad } from "../../hooks/useLoad";
import { patient as patientApi } from "../../services/patient";
import { formatDate } from "../../utils/format";
import { askAgainWhoAnswers, chooseHeyVoice, setHeySoma, useHasPickedVoice, useHeySoma, useHeyVoice, useMicrophoneBlocked } from "../../utils/soma-settings";
import { PasswordForm } from "../authentication/PasswordForm";
import { useSession } from "../authentication/session";
import { PhoneCard } from "./PhoneCard";

function HeySoma() {
  const on = useHeySoma();
  const blocked = useMicrophoneBlocked();
  const voice = useHeyVoice();
  const picked = useHasPickedVoice();
  return (
    <Card title="Hey Soma">
      {on ? (
        <>
          <p>“Hey Soma” is on. The microphone is in use whenever the portal is open.</p>
          {blocked && <p role="alert">The microphone is blocked. Allow it in your browser, then turn “Hey Soma” on again from the SOMA bar.</p>}
          <p><button type="button" className="btn" onClick={() => setHeySoma(false)}>Turn off “Hey Soma”</button></p>
        </>
      ) : (
        <p className="muted">“Hey Soma” is off. To turn it on, click the SOMA bar at the top of the page.</p>
      )}
      <fieldset className="voice-choice">
        <legend className="muted">Who answers you? (the voice assistant and the visual assistant)</legend>
        {([["ved", "Male (Ved)"], ["ira", "Female (Ira)"]] as const).map(([value, label]) => (
          <label key={value}><input type="radio" name="hey-voice" checked={voice === value} onChange={() => chooseHeyVoice(value)} />{label}</label>
        ))}
      </fieldset>
      {picked
        ? <p><button type="button" className="btn" onClick={askAgainWhoAnswers}>Ask me to choose again next time</button></p>
        : <p className="muted">The visual assistant will ask you to choose, once.</p>}
    </Card>
  );
}

export function Settings() {
  const { signOut } = useSession();
  const [confirming, setConfirming] = useState(false);
  const load = useLoad((s) => patientApi.getAccount(s));
  return (
    <>
      <PageHeader art="settings" eyebrow="Your account" title="Settings" intro="Your account and security." />
      <div className="split">
      <div className="stack">
      <Gate load={load}>
        {(account) => (
          <Card title="Account">
            <Facts items={[["Sign-in email", account.email], ["Hospital", account.organisation_name], ["Password last set", formatDate(account.password_changed_at)]]} />
            <p className="muted">To change your email address, contact your hospital.</p>
          </Card>
        )}
      </Gate>
      <PhoneCard />
      <Card title="Change password">
        <p className="muted">After changing your password you will be asked to sign in again.</p>
        <PasswordForm />
      </Card>
      </div>
      <div className="stack">
      <HeySoma />
      <Card title="This session">
        <p>You are signed in on this device. The session ends by itself after a period without activity.</p>
        <button type="button" className="btn" onClick={() => setConfirming(true)}>Sign out of this device</button>
      </Card>
      <Card title="Privacy">
        <p><Link to="/portal/privacy">Privacy and consent</Link></p>
      </Card>
      </div>
      </div>
      <ConfirmDialog open={confirming} title="Sign out?" confirmLabel="Sign out" onCancel={() => setConfirming(false)} onConfirm={() => { setConfirming(false); void signOut(); }}>
        <p>You will need your email address and password to sign in again.</p>
      </ConfirmDialog>
    </>
  );
}
