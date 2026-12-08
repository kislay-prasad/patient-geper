import { useEffect, type ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";
import { GeFilePencil } from "../authentication/GeFilePencil";
import { LoginBackdrop } from "../authentication/LoginBackdrop";
import { useSession } from "../authentication/session";

// The entry pages anyone can open. They call no patient API and show no hospital, test, price or contact: before sign-in
// the portal does not know which hospital is meant. "Get Started" opens the directory of listed hospitals (/hospitals).

function Public({ title, welcome, children }: { title: string; welcome?: boolean; children: ReactNode }) {
  const { status } = useSession();
  useEffect(() => { document.title = `${title} · MY GE FILE`; }, [title]);
  if (status === "authenticated") return <Navigate to="/portal/dashboard" replace />;
  return (
    <main className={welcome ? "auth-page login welcome" : "auth-page login single"}>
      <LoginBackdrop />
      {children}
    </main>
  );
}

export function Welcome() {
  return (
    <Public title="Welcome" welcome>
      <div className="login-brand">
        <h1><GeFilePencil /></h1>
        <p className="login-tagline">Your genetic tests and reports, in one place.</p>
        <span className="login-accent" aria-hidden="true" />
        <div className="welcome-actions">
          <Link className="btn btn-primary" to="/hospitals">Get Started</Link>
          <Link className="btn" to="/portal/login">Sign In</Link>
        </div>
        <p className="entry-links"><Link to="/support">Need help?</Link></p>
      </div>
    </Public>
  );
}

export function Support() {
  return (
    <Public title="Support">
      <div className="auth-card">
        <h1>Support</h1>
        <p>For an account, a forgotten password or a question about a test or report, contact your hospital using the details they gave you.</p>
        <p>This portal cannot give medical advice. For a medical concern, speak to your doctor. In an emergency, call your local emergency number.</p>
        <Link className="btn btn-primary btn-wide" to="/portal/login">Sign In</Link>
        <p className="entry-links"><Link to="/">Back</Link><Link to="/hospitals">Find a hospital</Link></p>
      </div>
    </Public>
  );
}
