import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Badge } from "../../components/ui";
import { shortRef, type StatusTone } from "./model";
import "./portal.css";

export const StatusBadge = ({ tone, children }: { tone: StatusTone; children: ReactNode }) => <Badge tone={tone}>{children}</Badge>;

/** "n of 6 steps recorded as complete". `tone` colours the bar; a failed/cancelled test is never drawn as success. */
export function ProgressBar({ done, total, tone }: { done: number; total: number; tone: StatusTone }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="pp-progress">
      <div className="pp-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={`${done} of ${total} steps recorded as complete`}>
        <div className={`pp-progress-fill pp-tone-${tone}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="pp-progress-text">{done} of {total} steps complete</span>
    </div>
  );
}

/** A short quotable reference; the full identifier is shown only on request (it is never needed to use the portal). */
export function Ref({ id, label = "Reference" }: { id: string; label?: string }) {
  const [full, setFull] = useState(false); const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(id); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard unavailable: the id is selectable */ } };
  return (
    <span className="pp-ref">
      <span className="muted">{label}</span> <code aria-label={`${label} ${shortRef(id)}`}>{shortRef(id)}</code>{" "}
      <button type="button" className="pp-linkbtn" onClick={() => setFull((v) => !v)} aria-expanded={full}>{full ? "Hide full reference" : "Show full reference"}</button>
      {full && <span className="pp-ref-full"><code>{id}</code> <button type="button" className="pp-linkbtn" onClick={copy}>{copied ? "Copied" : "Copy"}</button></span>}
    </span>
  );
}

export function SectionCard({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return <section className="pp-card" aria-label={title}><div className="pp-card-head"><h2>{title}</h2>{aside}</div>{children}</section>;
}

export const BackLink = ({ to, children }: { to: string; children: ReactNode }) => <Link className="pp-back" to={to}>← {children}</Link>;

/** What this page cannot show yet, and why. Plain statements only; no fake controls. */
export function Unavailable({ title, children }: { title: string; children: ReactNode }) {
  return <div className="pp-unavailable" role="note"><strong>{title}</strong><p>{children}</p></div>;
}
