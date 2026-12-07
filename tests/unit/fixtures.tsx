// Synthetic records for tests only. Nothing under src/ imports this file.
import { render } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { vi } from "vitest";
import { App } from "../../src/app/App";
import { SessionProvider } from "../../src/features/authentication/session";

export const ORDER_ID = "11111111-1111-4111-8111-111111111111";
export const REPORT_1 = "22222222-2222-4222-8222-222222222222";
export const REPORT_2 = "33333333-3333-4333-8333-333333333333";

export const patient = { patient_id: "44444444-4444-4444-8444-444444444444", name: "Test Person", dob: "1990-02-03", sex: "F" };
export const account = { email: "test.person@example.test", password_changed_at: "2026-01-02T10:00:00Z", organisation_name: "Synthetic Hospital", organisation_phone: "000-000", organisation_email: null };
export const stages = (over: Record<string, string> = {}) =>
  Object.entries({ order: "completed", sample: "completed", qc: "completed", analysis: "completed", review: "completed", report: "completed", ...over }).map(([stage, state]) => ({ stage, state }));
export const order = { order_id: ORDER_ID, created_at: "2026-03-01T09:00:00Z", placed_at: "2026-03-02T09:00:00Z", cancelled_at: null, stages: stages() };
export const detail = { order_id: ORDER_ID, test_name: "Synthetic Panel", sample_received_at: "2026-03-05T09:00:00Z", quality_checked_at: "2026-03-06T09:00:00Z", analysis_completed_at: "2026-03-08T09:00:00Z" };
export const report1 = { report_id: REPORT_1, order_id: ORDER_ID, released_at: "2026-03-10T09:00:00Z", is_retracted: false };
export const report2 = { report_id: REPORT_2, order_id: ORDER_ID, released_at: "2026-03-20T09:00:00Z", is_retracted: false };
export const versions = [
  { ...report1, amends_report_id: null, superseded_by_report_id: REPORT_2 },
  { ...report2, amends_report_id: REPORT_1, superseded_by_report_id: null },
];
export const consent = { scope: "clinical_testing", recorded_at: "2026-02-28T09:00:00Z", withdrawn_at: null, status: "active" };

export interface Reply { status?: number; body?: unknown; network?: boolean; pdf?: string }
export type Routes = Record<string, Reply | (() => Reply)>;

export const signedIn = (): Routes => ({
  "GET /portal/me": { body: patient },
  "GET /portal/me/account": { body: account },
  "GET /portal/me/tests": { body: [order] },
  "GET /portal/me/test-details": { body: [detail] },
  "GET /portal/me/reports": { body: [report1, report2] },
  "GET /portal/me/trends": { body: versions },
  "GET /portal/me/consents": { body: [consent] },
  [`GET /portal/me/reports/${REPORT_1}`]: { body: report1 },
  [`GET /portal/me/reports/${REPORT_2}`]: { body: report2 },
});

/** Replace fetch with a table of answers. An unlisted call fails the way an unknown route would. */
export function serve(routes: Routes) {
  const fn = vi.fn(async (url: string, init: RequestInit = {}) => {
    const entry = routes[`${init.method ?? "GET"} ${url}`];
    const reply = typeof entry === "function" ? entry() : entry;
    if (!reply) return new Response(JSON.stringify({ detail: "Not Found" }), { status: 404 });
    if (reply.network) throw new TypeError("network");
    const status = reply.status ?? 200;
    if (reply.pdf !== undefined) {
      return new Response("%PDF-synthetic", { status, headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${reply.pdf}"` } });
    }
    return new Response(status === 204 ? null : JSON.stringify(reply.body ?? {}), { status });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

export const calls = (fn: ReturnType<typeof serve>) => fn.mock.calls.map(([url, init]) => `${init?.method ?? "GET"} ${url}`);

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

export function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SessionProvider>
        <App />
        <Where />
      </SessionProvider>
    </MemoryRouter>,
  );
}
