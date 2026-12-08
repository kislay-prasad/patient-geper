import { useEffect, useId, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Loaded } from "../../hooks/useLoad";
import type { Tone } from "../../utils/model";
import { Icon, type IconName } from "./Icon";

/** The illustration at the right of a page header: public/headers/<name>.webp, placed by the .art-<name> rule in app.css. */
export type HeaderArt = "tests" | "reports" | "timeline" | "insights" | "profile" | "privacy" | "settings" | "support";

export function PageHeader({ title, intro, eyebrow = "Personal genetics lab", art, children }: { title: string; intro?: ReactNode; eyebrow?: string; art?: HeaderArt; children?: ReactNode }) {
  useEffect(() => { document.title = `${title} · MY GE FILE`; }, [title]);
  return (
    <header className={art ? `page-header has-art art-${art}` : "page-header"}>
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 tabIndex={-1}>{title}</h1>
        {intro && <p className="muted">{intro}</p>}
      </div>
      {children}
    </header>
  );
}

export function Loading({ label = "Loading your information" }: { label?: string }) {
  return (
    <div className="skeleton" role="status">
      <span className="sr-only">{label}</span>
      <div /><div /><div />
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="notice notice-danger" role="alert">
      <Icon name="alert" />
      <div>
        <p>{message}</p>
        {onRetry && <button type="button" className="btn" onClick={onRetry}>Try again</button>}
      </div>
    </div>
  );
}

const NOTICE_ICON = { info: "info", warn: "alert", danger: "alert", success: "check" } as const;

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "danger" | "success"; title?: string; children?: ReactNode }) {
  return (
    <div className={`notice notice-${tone}`} role={tone === "danger" ? "alert" : tone === "success" ? "status" : undefined}>
      <Icon name={NOTICE_ICON[tone]} />
      <div>
        {title && <p className="notice-title">{title}</p>}
        {children}
      </div>
    </div>
  );
}

export function Empty({ title, icon = "info", children }: { title: string; icon?: IconName; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon name={icon} size={24} /></div>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/** Loading, error (with retry) and content for one or more requests. */
export function Gate<T>({ load, children }: { load: Loaded<T>; children: (data: T) => ReactNode }) {
  if (load.loading) return <Loading />;
  if (load.error !== null || load.data === null) return <ErrorState message={load.error ?? "Something went wrong."} onRetry={load.reload} />;
  return <>{children(load.data)}</>;
}

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Card({ title, action, children }: { title?: string; action?: { to: string; label: string }; children: ReactNode }) {
  const id = useId();
  return (
    <section className="card" aria-labelledby={title ? id : undefined}>
      {title && (
        <div className="card-head">
          <h2 id={id}>{title}</h2>
          {action && <Link to={action.to}>{action.label}</Link>}
        </div>
      )}
      {children}
    </section>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return <p className="back"><Link to={to}><Icon name="back" size={16} />{children}</Link></p>;
}

export function Facts({ items }: { items: Array<[string, ReactNode]> }) {
  return (
    <dl className="facts">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v ?? <span className="muted">Not recorded</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A modal confirmation using the platform's own dialog (focus is trapped and Escape closes it). */
export function ConfirmDialog({ open, title, confirmLabel, onConfirm, onCancel, children }: { open: boolean; title: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onCancel(); }}>
      <h2 id={id}>{title}</h2>
      {children}
      <div className="dialog-actions">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn btn-primary" onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </dialog>
  );
}
