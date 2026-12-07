# GEPER Clinical UI

Two separate front ends in one SPA, built against the real GEPER Clinical API
([kislay-prasad/GEPER](https://github.com/kislay-prasad/GEPER), `clinical/`):

- **Hospital staff** — `/app/login`, `/app/hospital/*`
- **Patient portal** — `/app/portal/login`, `/app/portal/*`

Stack: Vite, React 18, TypeScript, React Router. No mock data in the app.

```bash
npm install
GEPER_API_URL=http://localhost:8000 npm run dev   # http://localhost:5173/app/
npm test && npm run build
```

## Same-origin requirement (important)

The API's session cookies are `Secure; SameSite=Strict` (staff `Path=/`, patient `Path=/portal`) and
state-changing requests are refused unless `Origin` matches `Host` (`clinical/origin_guard.py`).
So the UI must be served from the **same origin** as the API. The dev server proxies
`/auth /clinic /admin /portal` without rewriting `Host`. In production, use one reverse proxy that
preserves `Host`, or list the UI origin in `CLINICAL_ALLOWED_ORIGINS`. The SPA lives under `/app`
because the API owns `/portal/*`.

## Built (Phase 1, all backed by existing routes)

Staff: login (org choice on 409, TOTP field), overview (real totals only), patient directory
(`q`/`sex`/`disabled`/paging, debounced), registration with confirmation, patient profile
(overview, orders, consent record/withdraw/history, account access), password change.
Patient: login, dashboard (counts computed from portal responses), profile, tests with the six
derived stages (QC failure and cancellation distinct), reports list/detail incl. 410 withdrawn
notice, report timeline from `/portal/me/trends`, password change, logout.

Session handling: staff and patient sessions are separate providers scoped to their own routes;
a 401 only clears its own realm; no patient identifier is ever sent to a `/portal/me*` route;
the client never reads or forwards a session credential; only GETs are retried.

## Deliberately NOT built (no backend contract)

Patient demographic editing, patient report download, clinical-measurement / variant-history
graphs, patient genomic findings, notifications, consent self-service, and the Phase 2 staff
workflows (lab, interpretation, approvals, audit, staff admin).

## Backend gaps found while building (affect the UI)

1. `GET /auth/me` returns only `user_id` and `org_id` — **no roles**. Navigation therefore cannot
   be role-aware; pages show an explicit "not permitted" state on 403 instead. A roles field on
   `/auth/me` is needed for the spec's role-based navigation.
2. No read of a patient's portal-login status. Reset / unlock / disable need `patient_login_id`,
   which is only returned once at creation, so the Account Access tab asks the Administrator to keep it.
3. Portal test items carry no test name, and staff order lists carry only `test_id` (names are
   joined from `GET /clinic/tests` when that route is permitted).
4. No consolidated dashboard API, so queue/QC/approval counts are not shown.
