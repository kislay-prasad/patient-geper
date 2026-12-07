import { useEffect, useRef, useState } from "react";
import { ApiError } from "../services/api-client";
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Staff, Patient } from "../services/sessions";
import { staffAuth } from "../services/staff";
import { portal } from "../services/portal";
import { ErrorBanner, Spinner } from "./ui";
import { usePermissions } from "../permissions";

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

const NAV: { to: string; label: string; any?: string[] }[] = [
  { to: "/hospital/dashboard", label: "Overview" },
  { to: "/hospital/patients", label: "Patients", any: ["patient.read", "patient.register"] },
  { to: "/hospital/orders", label: "Orders", any: ["order.read"] },
  { to: "/hospital/lab", label: "Laboratory", any: ["sample.read", "sample.accession"] },
  { to: "/hospital/reports", label: "Reports", any: ["report.read"] },
  { to: "/hospital/staff", label: "Staff", any: ["admin.staff"] },
  { to: "/hospital/organisation", label: "Organisation", any: ["admin.organisation"] },
  { to: "/hospital/activity", label: "Activity", any: ["admin.staff"] },
  { to: "/hospital/audit", label: "Audit", any: ["audit.read"] },
];

function StaffNav() {
  const { can, known } = usePermissions();
  return <>{NAV.filter((n) => !n.any || can(...n.any)).map((n) => <NavLink key={n.to} to={n.to} className={cls}>{n.label}</NavLink>)}
    {!known && <div className="who note">Role information unavailable: all areas shown; the server still enforces access.</div>}</>;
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
        {!restricted && <StaffNav />}
        <NavLink to="/hospital/account" className={cls}>My account</NavLink>
        <div className="spacer" />
        {user && <div className="who">{user.roles.length > 0 && <>{user.roles.join(", ")}<br /></>}Organisation<br /><span className="mono">{user.org_id}</span></div>}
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
  const loc = useLocation();
  const main = useRef<HTMLElement>(null); const firstRender = useRef(true);
  const [announce, setAnnounce] = useState("");
  // After an in-app navigation, tell assistive technology the page changed and restart keyboard position at the content.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    main.current?.focus({ preventScroll: true }); window.scrollTo(0, 0);
    setAnnounce(document.title);
  }, [loc.pathname]);
  const logout = async () => {
    let unconfirmed = false;
    // A 401 means there was no live session left (already signed out). Any other failure means the server may still
    // hold the session (the HttpOnly cookie cannot be cleared from JavaScript), so the patient is told.
    try { await portal.logout(); } catch (e) { unconfirmed = !(e instanceof ApiError && e.isUnauthorized); }
    clear(); nav("/portal/login", { replace: true, state: unconfirmed ? { logoutUnconfirmed: true } : undefined });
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
          <NavLink to="/portal/timeline" className={cls}>History</NavLink>
          <NavLink to="/portal/profile" className={cls}>My details</NavLink>
          <NavLink to="/portal/privacy" className={cls}>Privacy</NavLink>
        </>}
        <NavLink to="/portal/settings" className={cls}>Settings</NavLink>
      </nav>
      <main id="main" ref={main} tabIndex={-1} className="p-main"><Outlet /></main>
      <div role="status" aria-live="polite" className="sr-only">{announce}</div>
    </div>
  );
}
