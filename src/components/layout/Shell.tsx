import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useSession } from "../../features/authentication/session";
import { ConfirmDialog, Logo } from "../common/ui";

const NAV: Array<[string, string, string]> = [
  ["/portal/dashboard", "Dashboard", "M3 11 12 4l9 7v9h-6v-6H9v6H3z"],
  ["/portal/tests", "My tests", "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7 15h10"],
  ["/portal/reports", "My reports", "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"],
  ["/portal/timeline", "Timeline", "M6 3v18M6 7h8M6 12h12M6 17h6"],
  ["/portal/trends", "Health trends", "M4 19h16M5 15l4-5 4 3 6-8"],
  ["/portal/profile", "Profile", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6"],
  ["/portal/privacy", "Privacy & consent", "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"],
  ["/portal/settings", "Settings", "M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4"],
];

export function Shell() {
  const { patient, signOut } = useSession();
  const [menu, setMenu] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const main = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const first = useRef(true);

  // after a navigation, close the menu and move focus to the new page
  useEffect(() => {
    setMenu(false);
    if (first.current) { first.current = false; return; }
    main.current?.focus();
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <Link to="/portal/dashboard" className="brand"><Logo size={44} /><span>GEPER <small>Patient Portal</small></span></Link>
        <div className="topbar-end">
          <Link to="/portal/profile" className="who">{patient?.name}</Link>
          <button type="button" className="btn btn-small" onClick={() => setConfirming(true)}>Sign out</button>
          <button type="button" className="btn btn-small menu-button" aria-expanded={menu} aria-controls="nav" onClick={() => setMenu(!menu)}>Menu</button>
        </div>
      </header>
      <nav id="nav" className={menu ? "sidebar open" : "sidebar"} aria-label="Portal">
        <ul>
          {NAV.map(([to, label, d]) => (
            <li key={to}>
              <NavLink to={to}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d={d} /></svg>
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <main id="main" ref={main} tabIndex={-1} className="content">
        <Outlet />
      </main>
      <ConfirmDialog open={confirming} title="Sign out?" confirmLabel="Sign out" onCancel={() => setConfirming(false)} onConfirm={() => { setConfirming(false); void signOut(); }}>
        <p>You will need your email address and password to sign in again.</p>
      </ConfirmDialog>
    </div>
  );
}
