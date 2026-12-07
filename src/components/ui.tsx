import { useEffect, useRef, type ReactNode } from "react";

export function Spinner({ label = "Loading" }: { label?: string }) {
  return <div role="status" aria-live="polite" className="spinner"><span className="sr-only">{label}</span></div>;
}

export function Skeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="skeleton">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton-row" />)}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="banner banner-error">
      <span>{message}</span>
      {onRetry && <button className="btn btn-sm" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "success" | "danger"; title?: string; children: ReactNode }) {
  return (
    <div role={tone === "danger" || tone === "warn" ? "alert" : "status"} className={`banner banner-${tone}`}>
      <div>{title && <strong>{title} </strong>}{children}</div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><h3>{title}</h3>{children && <p>{children}</p>}</div>;
}

export function Badge({ tone, children }: { tone: "neutral" | "good" | "warn" | "bad" | "info"; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Field({ label, htmlFor, error, hint, children }: { label: string; htmlFor: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <div className="hint" id={`${htmlFor}-hint`}>{hint}</div>}
      {error && <div className="field-error" id={`${htmlFor}-err`} role="alert">{error}</div>}
    </div>
  );
}

/** Accessible modal confirmation (focus moves in, Escape cancels). */
export function ConfirmDialog(props: {
  title: string; children: ReactNode; confirmLabel: string; danger?: boolean; busy?: boolean; confirmDisabled?: boolean;
  error?: string | null; onConfirm: () => void; onCancel: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !props.busy) props.onCancel(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev?.focus(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="dlg-title" ref={ref}>
        <h2 id="dlg-title">{props.title}</h2>
        <div className="modal-body">{props.children}</div>
        {props.error && <ErrorBanner message={props.error} />}
        <div className="modal-actions">
          <button className="btn" onClick={props.onCancel} disabled={props.busy}>Cancel</button>
          <button className={`btn ${props.danger ? "btn-danger" : "btn-primary"}`} onClick={props.onConfirm} disabled={props.busy || props.confirmDisabled}>
            {props.busy ? "Working…" : props.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Pagination({ total, limit, offset, onChange }: { total: number; limit: number; offset: number; onChange: (offset: number) => void }) {
  if (total <= limit) return total ? <div className="pager"><span>{total} result{total === 1 ? "" : "s"}</span></div> : null;
  const from = offset + 1, to = Math.min(offset + limit, total);
  return (
    <nav className="pager" aria-label="Pagination">
      <span>{from}–{to} of {total}</span>
      <button className="btn btn-sm" disabled={offset <= 0} onClick={() => onChange(Math.max(0, offset - limit))}>Previous</button>
      <button className="btn btn-sm" disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>Next</button>
    </nav>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div><h1>{title}</h1>{subtitle && <p className="muted">{subtitle}</p>}</div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

/** Fresh authenticator code for step-up actions (the backend decides whether one is needed). */
export function TotpField({ value, onChange, required, id = "totp" }: { value: string; onChange: (v: string) => void; required?: boolean; id?: string }) {
  return (
    <Field label="Authenticator code" htmlFor={id} hint={required ? "Required for this action." : "Needed only for sensitive changes (for example Approver or Administrator roles)."}>
      <input id={id} inputMode="numeric" autoComplete="one-time-code" value={value} onChange={(e) => onChange(e.target.value)} maxLength={16} />
    </Field>
  );
}

export function Tabs({ children, label }: { children: ReactNode; label: string }) {
  return <nav className="tabs" aria-label={label}>{children}</nav>;
}

/** Reveal-once secret (e.g. an invitation token). Never stored; cleared when dismissed. */
export function OneTimeSecret({ label, value, onDismiss }: { label: string; value: string; onDismiss: () => void }) {
  return (
    <div className="banner banner-warn" role="alert" style={{ flexDirection: "column", alignItems: "stretch" }}>
      <strong>{label}</strong>
      <p style={{ margin: "4px 0" }}>This is shown once. Copy it now and hand it over securely; it cannot be shown again.</p>
      <code style={{ background: "#fff", padding: 8, borderRadius: 6, userSelect: "all" }}>{value}</code>
      <div style={{ marginTop: 8 }}><button className="btn btn-sm" onClick={() => void navigator.clipboard?.writeText(value)}>Copy</button> <button className="btn btn-sm" onClick={onDismiss}>I have copied it</button></div>
    </div>
  );
}
