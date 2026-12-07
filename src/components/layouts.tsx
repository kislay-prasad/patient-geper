import { NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Staff, Patient } from "../services/sessions";
import { staffAuth } from "../services/staff";
import { portal } from "../services/portal";
import { ErrorBanner, Spinner } from "./ui";

const cls = ({ isActive }: { isActive: boolean }) => (isActive ? "active" : undefined);

/** Gate: staff session required. Anonymous → staff login; password change required → forced change screen. */
export function StaffGate() {
  const { status, expired, refresh } = Staff.useSession();
  const loc = useLocation();
  if (status === "loading") return <Spinner />;
  if (status === "error") return <div className="content"><ErrorBanner message="The service is unavailable right now." onRetry={() => void refresh()} /></div>;
  if (status === "anonymous") return <Navigate to="/login" replace state={{ from: loc.pathname, expired }} />;
  if (status === "password_change_required" && loc.pathname !== "/hospital/account") return <Navigate to="/hospital/account" replace />;
  return <StaffLayout />;
}

function StaffLayout() {
  const { user, status, clear } = Staff.useSession();
  const nav = useNavigate();
  const logout = async () => {
    try { await staffAuth.logout(); } catch { /* the session is cleared locally either way */ }
    clear(); nav("/login", { replace: true });
  };
  const restricted = status === "password_change_required";
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <nav className="sidebar" aria-label="Hospital navigation">
        <div className="brand">GEPER Clinical</div>
        {!restricted && <>
          <NavLink to="/hospital/dashboard" className={cls}>Overview</NavLink>
          <NavLink to="/hospital/patients" className={cls}>Patients</NavLink>
        </>}
        <NavLink to="/hospital/account" className={cls}>My account</NavLink>
        <div className="spacer" />
        {user && <div className="who">Organisation<br /><span className="mono">{user.org_id}</span></div>}
        <button className="btn btn-sm" onClick={logout}>Sign out</button>
      </nav>
      <main id="main" className="content"><Outlet /></main>
    </div>
  );
}

export function PatientGate() {
  const { status, expired, refresh } = Patient.useSession();
  const loc = useLocation();
  if (status === "loading") return <Spinner />;
  if (status === "error") return <div className="p-shell"><ErrorBanner message="The service is unavailable right now." onRetry={() => void refresh()} /></div>;
  if (status === "anonymous") return <Navigate to="/portal/login" replace state={{ expired }} />;
  if (status === "password_change_required" && loc.pathname !== "/portal/settings") return <Navigate to="/portal/settings" replace />;
  return <PatientLayout />;
}

function PatientLayout() {
  const { user, status, clear } = Patient.useSession();
  const nav = useNavigate();
  const logout = async () => {
    try { await portal.logout(); } catch { /* cleared locally either way */ }
    clear(); nav("/portal/login", { replace: true });
  };
  const restricted = status === "password_change_required";
  return (
    <div className="p-shell">
      <a className="skip" href="#main">Skip to content</a>
      <header className="p-head">
        <span className="brand">GEPER Patient Portal</span>
        <span>{user ? <>{user.name} · </> : null}<button className="btn btn-sm" onClick={logout}>Sign out</button></span>
      </header>
      <nav className="p-nav" aria-label="Patient navigation">
        {!restricted && <>
          <NavLink to="/portal/dashboard" className={cls}>Home</NavLink>
          <NavLink to="/portal/tests" className={cls}>My tests</NavLink>
          <NavLink to="/portal/reports" className={cls}>My reports</NavLink>
          <NavLink to="/portal/timeline" className={cls}>Timeline</NavLink>
          <NavLink to="/portal/profile" className={cls}>My details</NavLink>
        </>}
        <NavLink to="/portal/settings" className={cls}>Settings</NavLink>
      </nav>
      <main id="main"><Outlet /></main>
    </div>
  );
}
