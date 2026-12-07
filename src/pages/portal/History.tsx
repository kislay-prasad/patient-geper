import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { portal } from "../../services/portal";
import { useLoad } from "../../components/hooks";
import { useVersionInfo } from "./data";
import { Empty, ErrorBanner, Notice, PageHeader, Skeleton } from "../../components/ui";
import { formatDate, formatDateTime } from "../../utils/format";
import { historyPoints, type HistoryPoint, type StatusTone } from "./model";
import { SectionCard, Unavailable, usePageTitle, VersionInfoWarning } from "./parts";

const H = 190, PAD = 44, LANE: Record<HistoryPoint["lane"], number> = { test: 60, report: 130 };
const COLOUR_WORD: Record<StatusTone, string> = { neutral: "ordered / no concern", good: "released", bad: "needs attention", warn: "cancelled or superseded", info: "amended" };

/** A real-data timeline: when tests were ordered and reports released. It plots DATES only. There are no measurements. */
function HistoryChart({ pts }: { pts: HistoryPoint[] }) {
  const nav = useNavigate();
  // Draw in real pixels: the SVG's coordinate width follows its container, so text stays ~12px on a phone
  // instead of a fixed 720-unit drawing being scaled down to unreadable.
  const box = useRef<HTMLElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const measure = () => setW(Math.max(300, Math.round(el.clientWidth)));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const t = pts.map((p) => Date.parse(p.at)); const lo = Math.min(...t), hi = Math.max(...t), span = hi - lo || 1;
  const x = (iso: string) => (hi === lo ? W / 2 : PAD + ((Date.parse(iso) - lo) / span) * (W - 2 * PAD));
  // Markers on the same day would draw on top of each other and hide how many there are: stack them upward.
  const seen = new Map<string, number>();
  const yOf = (p: HistoryPoint) => { const k = `${p.lane}-${Math.round(x(p.at))}`; const n = seen.get(k) ?? 0; seen.set(k, n + 1); return LANE[p.lane] - Math.min(n, 3) * 14; };
  return (
    <figure ref={box} style={{ margin: 0 }}>
      <svg className="pp-chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Timeline of tests ordered and reports released. The same information is in the table below.">
        {(["test", "report"] as const).map((l) => <g key={l}><line className="axis" x1={PAD} x2={W - PAD} y1={LANE[l]} y2={LANE[l]} /><text className="lane" x={PAD} y={LANE[l] - 26}>{l === "test" ? "Tests ordered" : "Reports released"}</text></g>)}
        {pts.map((p) => (
          <g key={p.key} className="mark" tabIndex={0} role="link" aria-label={`${p.label}, ${formatDate(p.at)}`} onClick={() => nav(p.to)} onKeyDown={(e) => { if (e.key === "Enter") nav(p.to); }}>
            <title>{`${p.label}, ${formatDate(p.at)}`}</title><circle className={`t-${p.tone}`} cx={x(p.at)} cy={yOf(p)} r={7} />
          </g>))}
        <text className="tick" x={PAD} y={H - 8} textAnchor="start">{formatDate(new Date(lo).toISOString())}</text>
        {hi !== lo && <text className="tick" x={W - PAD} y={H - 8} textAnchor="end">{formatDate(new Date(hi).toISOString())}</text>}
      </svg>
      <figcaption className="pp-legend">
        {(["neutral", "good", "info", "warn", "bad"] as StatusTone[]).map((tn) => <span key={tn}><i className={`pp-tone-${tn}`} style={{ background: `var(--${tn === "neutral" ? "muted" : tn === "good" ? "good" : tn === "bad" ? "bad" : tn === "warn" ? "warn" : "info"})` }} />{COLOUR_WORD[tn]}</span>)}
      </figcaption>
    </figure>
  );
}

export function PortalHistory() {
  usePageTitle("History");
  const tests = useLoad(() => portal.tests(), []);
  const reports = useLoad(() => portal.reports(), []);
  const trends = useVersionInfo();
  const loading = tests.loading || reports.loading;
  const err = tests.error ?? reports.error;
  const pts = historyPoints(tests.data ?? [], reports.data ?? [], trends.points);
  return (
    <>
      <PageHeader title="History and trends" subtitle="When your tests were ordered and your reports released." />
      <Notice tone="info" title="This is a timeline, not a graph of results.">It shows dates only. A mark on the timeline is not a test result and does not mean anything about your health.</Notice>
      <VersionInfoWarning failed={trends.failed} onRetry={trends.reload} />
      {loading ? <Skeleton rows={4} /> : err ? <ErrorBanner message={err} onRetry={() => { tests.reload(); reports.reload(); }} /> : !pts.length ? (
        <Empty title="Nothing to show yet">Your history will appear once a test has been ordered for you.</Empty>
      ) : (
        <>
          <SectionCard title="Timeline">
            {pts.length < 2 ? <p className="muted">There is only one event so far, so there is nothing to compare over time yet. It is listed below.</p> : <HistoryChart pts={pts} />}
          </SectionCard>
          <SectionCard title="All events">
            <div className="pp-table-wrap"><table className="pp-table"><caption className="sr-only">Tests ordered and reports released, oldest first</caption>
              <thead><tr><th scope="col">Date</th><th scope="col">Event</th><th scope="col"><span className="sr-only">Link</span></th></tr></thead>
              <tbody>{pts.map((p) => <tr key={p.key}><td>{formatDateTime(p.at)}</td><td>{p.label}</td><td><Link to={p.to}>View</Link></td></tr>)}</tbody></table></div>
          </SectionCard>
        </>)}
      <SectionCard title="Measurements over time">
        <Unavailable title="Not available yet">
          Charts of clinical measurements, results over time or comparisons with reference ranges need data that the hospital system does not currently share with the portal
          (it provides no measurements, units or reference ranges). Nothing is estimated or drawn in their place.
        </Unavailable>
      </SectionCard>
    </>
  );
}
