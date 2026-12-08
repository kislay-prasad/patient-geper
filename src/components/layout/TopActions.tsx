import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { reports as reportsApi } from "../../services/reports";
import { getTests } from "../../services/tests";
import { firstName } from "../../utils/format";
import { recordNotices, type RecordNotice } from "../../utils/model";
import { Icon } from "../common/Icon";

// Notices are read from the patient's own records: there is no notification service, and nothing is "unread". The
// dashboard hands over the ones it has already worked out; opening the bell reads the records again. Memory only.
interface Notices { notices: RecordNotice[] | null; publish: (n: RecordNotice[]) => void }
const Ctx = createContext<Notices>({ notices: null, publish: () => undefined });
export const useNotices = () => useContext(Ctx);

export function NoticesProvider({ children }: { children: ReactNode }) {
  const [notices, publish] = useState<RecordNotice[] | null>(null);
  return <Ctx.Provider value={{ notices, publish }}>{children}</Ctx.Provider>;
}

/** A button that opens a small panel. Escape, a click or focus elsewhere, or a new page closes it. */
function Popover({ id, className, label, button, onOpen, children }: { id: string; className: string; label?: string; button: ReactNode; onOpen?: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); toggle.current?.focus(); } };
    const onElsewhere = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onElsewhere);
    document.addEventListener("focusin", onElsewhere);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onElsewhere); document.removeEventListener("focusin", onElsewhere); };
  }, [open]);
  return (
    <div className="popover" ref={box} onClick={(e) => { if ((e.target as Element).closest(".popover-panel a, .popover-panel button")) setOpen(false); }}>
      <button ref={toggle} type="button" className={className} aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => { if (!open) onOpen?.(); setOpen(!open); }}>{button}</button>
      {open && <div id={id} className="popover-panel">{children}</div>}
    </div>
  );
}

export function Bell() {
  const { notices, publish } = useNotices();
  const [failed, setFailed] = useState(false);
  const read = () => {
    setFailed(false);
    Promise.all([getTests(), reportsApi.getAll(), reportsApi.getVersions()]).then(
      ([tests, reportList, versions]) => publish(recordNotices(tests, reportList, versions)),
      () => setFailed(true),
    );
  };
  const count = notices?.length ?? 0;
  return (
    <Popover id="notices" className="round-button" label={count ? `Notifications, ${count} to look at` : "Notifications"} onOpen={read}
      button={<><Icon name="bell" />{count > 0 && <span className="dot" aria-hidden="true" />}</>}>
      <p className="popover-title">From your records</p>
      {failed ? <p role="alert">Your records could not be checked just now.</p>
        : notices === null ? <p className="muted" role="status">Checking your records…</p>
        : notices.length === 0 ? <p className="muted">Nothing in your records needs attention.</p>
        : (
          <ul className="list">
            {notices.map((n) => <li key={n.key}><Link to={n.to}>{n.title}</Link><p className="muted">Ref {n.ref}</p></li>)}
          </ul>
        )}
    </Popover>
  );
}

const initials = (name: string) => name.trim().split(/\s+/).map((w) => w[0]).filter((_, i, all) => i === 0 || i === all.length - 1).join("").toUpperCase();

export function ProfileMenu({ name, onSignOut }: { name: string; onSignOut: () => void }) {
  return (
    <Popover id="account-menu" className="profile-button" label={`Account for ${name}`}
      button={<><span className="avatar" data-initials={initials(name)} aria-hidden="true" /><span className="who-name">{firstName(name)}</span><Icon name="down" size={16} /></>}>
      <p className="popover-title">{name}</p>
      <ul className="menu-list">
        <li><Link to="/portal/profile"><Icon name="profile" size={18} />Your profile</Link></li>
        <li><Link to="/portal/settings"><Icon name="settings" size={18} />Account settings</Link></li>
        <li><button type="button" onClick={onSignOut}><Icon name="back" size={18} />Sign out</button></li>
      </ul>
    </Popover>
  );
}
