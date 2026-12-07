import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { patients } from "../../services/staff";
import { useDebounced, useLoad } from "../../components/hooks";
import { Badge, Empty, ErrorBanner, PageHeader, Pagination, Skeleton } from "../../components/ui";
import { formatDate, formatDateTime, sexLabel, SEX_OPTIONS } from "../../utils/format";

const LIMIT = 25;

export function PatientDirectory() {
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const [text, setText] = useState(sp.get("q") ?? "");
  const q = useDebounced(text.trim());
  const sex = sp.get("sex") ?? ""; const disabled = sp.get("disabled") ?? "";
  const offset = Number(sp.get("offset") ?? 0) || 0;

  const setParam = (k: string, v: string, resetOffset = true) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v); else n.delete(k);
    if (resetOffset && k !== "offset") n.delete("offset");
    setSp(n, { replace: true });
  };
  // The backend requires q to be 2+ chars; shorter input is treated as "no search" client-side.
  const effectiveQ = q.length >= 2 ? q : undefined;
  const res = useLoad((signal) => patients.list({ q: effectiveQ, sex: sex || undefined, disabled: disabled || undefined, limit: LIMIT, offset }, signal), [effectiveQ, sex, disabled, offset]);

  return (
    <>
      <PageHeader title="Patients" actions={<Link className="btn btn-primary" to="/hospital/patients/register">Register patient</Link>} />
      <div className="toolbar" role="search">
        <div className="field"><label htmlFor="q">Search by name</label>
          <input id="q" type="search" value={text} onChange={(e) => { setText(e.target.value); const n = new URLSearchParams(sp); n.delete("offset"); if (e.target.value.trim()) n.set("q", e.target.value.trim()); else n.delete("q"); setSp(n, { replace: true }); }} placeholder="At least 2 characters" />
        </div>
        <div className="field"><label htmlFor="sex">Sex</label>
          <select id="sex" value={sex} onChange={(e) => setParam("sex", e.target.value)}>
            <option value="">All</option>{SEX_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select></div>
        <div className="field"><label htmlFor="dis">Status</label>
          <select id="dis" value={disabled} onChange={(e) => setParam("disabled", e.target.value)}>
            <option value="">All</option><option value="false">Active</option><option value="true">Disabled</option>
          </select></div>
      </div>
      {text.trim().length === 1 && <p className="hint">Type at least 2 characters to search by name.</p>}
      {res.error && <ErrorBanner message={res.error} onRetry={res.reload} />}
      {res.loading ? <Skeleton /> : res.data && (res.data.items.length === 0 ? (
        <Empty title={effectiveQ || sex || disabled ? "No patients match your search" : "No patients registered yet"}>
          {effectiveQ || sex || disabled ? "Try a different name or clear the filters." : "Register the first patient to get started."}
        </Empty>
      ) : (
        <>
          <div className="table-wrap"><table>
            <thead><tr><th>Patient ID</th><th>Name</th><th>Date of birth</th><th>Sex</th><th>Registered</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {res.data.items.map((p) => (
                <tr key={p.patient_id} className="row-link" onDoubleClick={() => nav(`/hospital/patients/${p.patient_id}`)}>
                  <td><code>{p.patient_id}</code></td><td>{p.name}</td><td>{formatDate(p.dob)}</td><td>{sexLabel(p.sex)}</td>
                  <td>{formatDateTime(p.created_at)}</td><td>{p.disabled ? <Badge tone="warn">Disabled</Badge> : <Badge tone="good">Active</Badge>}</td>
                  <td><Link to={`/hospital/patients/${p.patient_id}`} aria-label={`Open ${p.name}`}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <Pagination total={res.data.total} limit={res.data.limit} offset={res.data.offset} onChange={(o) => setParam("offset", o ? String(o) : "", false)} />
        </>
      ))}
    </>
  );
}
