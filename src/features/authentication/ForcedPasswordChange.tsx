import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { Loading, Logo, Notice } from "../../components/common/ui";
import { PasswordForm } from "./PasswordForm";
import { useSession } from "./session";

export function ForcedPasswordChange() {
  const { status, signOut } = useSession();
  useEffect(() => { document.title = "Choose a new password · GEPER Patient Portal"; }, []);
  if (status === "loading") return <Loading />;
  if (status === "authenticated") return <Navigate to="/portal/settings" replace />;
  if (status !== "password_change_required") return <Navigate to="/portal/login" replace />;
  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-brand"><Logo size={64} /><h1>Choose a new password</h1></div>
        <Notice>Your password was set for you. Choose your own before you continue.</Notice>
        <PasswordForm />
        <button type="button" className="btn btn-link" onClick={() => void signOut()}>Sign out</button>
      </div>
    </main>
  );
}
