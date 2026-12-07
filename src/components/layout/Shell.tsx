import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useSession } from "../../features/authentication/session";
import { ErrorBoundary } from "../common/ErrorBoundary";
import { Icon, type IconName } from "../common/Icon";
import { ConfirmDialog, Logo } from "../common/ui";

const NAV: Array<[string, Array<[string, string, IconName]>]> = [
  ["Your care", [
    ["/portal/dashboard", "Dashboard", "home"],
    ["/portal/tests", "My tests", "test"],
    ["/portal/reports", "My reports", "report"],
    ["/portal/timeline", "Timeline", "timeline"],
    ["/portal/trends", "Health trends", "trend"],
  ]],
  ["Your account", [
    ["/portal/profile", "Profile", "profile"],
    ["/portal/privacy", "Privacy & consent", "shield"],
    ["/portal/settings", "Settings", "settings"],
  ]],
];

const initials = (name: string) => name.trim().split(/\s+/).map((w) => w[0]).filter((_, i, all) => i === 0 || i === all.length - 1).join("").toUpperCase();

export function Shell() {
  const { patient, signOut } = useSession();
  const [menu, setMenu] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const main = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();
  const first = useRef(true);

  // after a navigation, close the menu and move focus to the new page
  useEffect(() => {
    setMenu(false);
    if (first.current) { first.current = false; return; }
    main.current?.focus();
    window.scrollTo(0, 0);
  }, [pathname]);

  // Escape closes the open menu and returns focus to its button
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenu(false); toggle.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menu]);

  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <Link to="/portal/dashboard" className="brand"><Logo size={52} /><span>GEPER <small>Patient Portal</small></span></Link>
        <div className="topbar-end">
          {patient && (
            <Link to="/portal/profile" className="who">
              <span className="avatar" aria-hidden="true">{initials(patient.name)}</span>
              <span className="who-name">{patient.name}</span>
            </Link>
          )}
          <button type="button" className="btn btn-small" onClick={() => setConfirming(true)}>Sign out</button>
          <button ref={toggle} type="button" className="btn btn-small menu-button" aria-expanded={menu} aria-controls="nav" onClick={() => setMenu(!menu)}>
            <Icon name={menu ? "close" : "menu"} size={18} />Menu
          </button>
        </div>
      </header>
      <nav id="nav" className={menu ? "sidebar open" : "sidebar"} aria-label="Portal">
        <div className="sidebar-inner">
          {NAV.map(([group, links]) => (
            <div key={group}>
              <p className="nav-group" id={`nav-${group.replace(/\s+/g, "-")}`}>{group}</p>
              <ul aria-labelledby={`nav-${group.replace(/\s+/g, "-")}`}>
                {links.map(([to, label, icon]) => (
                  <li key={to}>
                    <NavLink to={to} onClick={() => setMenu(false)}><Icon name={icon} />{label}</NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>
      <main id="main" ref={main} tabIndex={-1} className="content">
        {/* keyed by address, so moving to another page leaves a failed one behind */}
        <ErrorBoundary key={pathname}><Outlet /></ErrorBoundary>
      </main>
      <ConfirmDialog open={confirming} title="Sign out?" confirmLabel="Sign out" onCancel={() => setConfirming(false)} onConfirm={() => { setConfirming(false); void signOut(); }}>
        <p>You will need your email address and password to sign in again.</p>
      </ConfirmDialog>
    </div>
  );
}
