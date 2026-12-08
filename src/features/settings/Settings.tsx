import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, ConfirmDialog, Facts, Gate, PageHeader } from "../../components/common/ui";
import { useLoad } from "../../hooks/useLoad";
import { patient as patientApi } from "../../services/patient";
import { formatDate } from "../../utils/format";
import { PasswordForm } from "../authentication/PasswordForm";
import { useSession } from "../authentication/session";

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
      <Card title="Change password">
        <p className="muted">After changing your password you will be asked to sign in again.</p>
        <PasswordForm />
      </Card>
      </div>
      <div className="stack">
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
