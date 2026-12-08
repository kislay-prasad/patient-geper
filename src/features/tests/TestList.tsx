import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Badge, Empty, Gate, PageHeader } from "../../components/common/ui";
import { StageMeter } from "../../components/tests/StageTracker";
import { useLoad } from "../../hooks/useLoad";
import { reports as reportsApi } from "../../services/reports";
import { getTests } from "../../services/tests";
import { formatDate, shortRef } from "../../utils/format";
import { isStanding, lastUpdate, matchesFilter, progress, searchTests, sortTests, testName, testStatus, type TestFilter, type TestSort } from "../../utils/model";

const FILTERS: Array<[TestFilter, string]> = [["all", "All"], ["in_progress", "In progress"], ["completed", "Report released"], ["attention", "Needs attention"], ["cancelled", "Cancelled"]];
export const PAGE_SIZE = 10;

export function TestList() {
  const load = useLoad((s) => Promise.all([getTests(s), reportsApi.getAll(s)]));
  const [params, setParams] = useSearchParams();
  const requested = params.get("status") as TestFilter | null;
  const filter: TestFilter = FILTERS.some(([k]) => k === requested) ? requested! : "all";
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<TestSort>("newest");
  const [page, setPage] = useState(0);

  return (
    <>
      <PageHeader art="tests" title="My tests & orders" intro="Every test your hospital has ordered for you." />
      <Gate load={load}>
        {([tests, reportList]) => {
          if (!tests.length) return <Empty title="No tests yet" icon="test"><p>Your tests will appear here once your hospital creates an order.</p></Empty>;
          const found = sortTests(searchTests(tests.filter((t) => matchesFilter(t, filter)), query), sort, reportList);
          const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
          const current = Math.min(page, pages - 1);
          return (
            <>
              <div className="card toolbar">
                <div>
                  <label htmlFor="search">Search by name or reference</label>
                  <input id="search" type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
                </div>
                <div>
                  <label htmlFor="status">Status</label>
                  <select id="status" value={filter} onChange={(e) => { setParams(e.target.value === "all" ? {} : { status: e.target.value }, { replace: true }); setPage(0); }}>
                    {FILTERS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="sort">Sort</label>
                  <select id="sort" value={sort} onChange={(e) => { setSort(e.target.value as TestSort); setPage(0); }}>
                    <option value="newest">Newest order first</option>
                    <option value="oldest">Oldest order first</option>
                    <option value="updated">Recently updated</option>
                  </select>
                </div>
              </div>
              <p className="muted" role="status">{found.length} of {tests.length} test{tests.length === 1 ? "" : "s"}</p>
              {found.length === 0 ? <Empty title="No matching tests"><p>Try a different search or status.</p></Empty> : (
                <ul className="records">
                  {found.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((t) => {
                    const status = testStatus(t);
                    const p = progress(t);
                    const hasReport = reportList.some((r) => isStanding(r) && !r.is_retracted && r.order_id === t.order_id);
                    return (
                      <li key={t.order_id} className="card">
                        <div className="row">
                          <div>
                            <h2><Link to={`/portal/tests/${t.order_id}`}>{testName(t)}</Link></h2>
                            <p className="muted">Ref {shortRef(t.order_id)} · ordered {formatDate(t.created_at)} · last update {formatDate(lastUpdate(t, reportList))}</p>
                          </div>
                          <Badge tone={status.tone}>{status.label}</Badge>
                        </div>
                        <StageMeter order={t} />
                        <p className="muted">{p.done} of {p.total} steps completed · {hasReport ? "Report available" : "No report available"}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
              {pages > 1 && (
                <nav className="pager" aria-label="Pages">
                  <button type="button" className="btn" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
                  <span>Page {current + 1} of {pages}</span>
                  <button type="button" className="btn" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>Next</button>
                </nav>
              )}
            </>
          );
        }}
      </Gate>
    </>
  );
}
