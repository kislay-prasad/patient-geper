import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { Loading, Notice } from "../../components/common/ui";
import { Wordmark } from "../../components/layout/Wordmark";
import { PasswordForm } from "./PasswordForm";
import { useSession } from "./session";

export function ForcedPasswordChange() {
  const { status, signOut } = useSession();
  useEffect(() => { document.title = "Choose a new password · MY GE FILE"; }, []);
  if (status === "loading") return <Loading />;
  if (status === "authenticated") return <Navigate to="/portal/settings" replace />;
  if (status !== "password_change_required") return <Navigate to="/portal/login" replace />;
  return (
    <main className="auth-page lab-auth">
      <div className="auth-card">
        <div className="auth-brand"><Wordmark /><h1>Choose a new password</h1></div>
        <Notice>Your password was set for you. Choose your own before you continue.</Notice>
        <PasswordForm />
        <button type="button" className="btn btn-link" onClick={() => void signOut()}>Sign out</button>
      </div>
    </main>
  );
}
