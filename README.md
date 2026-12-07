# GEPER Clinical UI

Two separate front ends in one SPA, built against the real GEPER Clinical API
([kislay-prasad/GEPER](https://github.com/kislay-prasad/GEPER), `clinical/`) — the backend is the source of truth and
is **not modified by this repository** (see `docs/backend-patches/`).

- **Hospital staff** — `/app/login`, `/app/hospital/*` (overview, patients, orders, laboratory, reports, staff, organisation, activity, audit)
- **Patient portal** — `/app/portal/login`, `/app/portal/*` (tests with progress stages, reports, timeline, settings)

Stack: Vite, React 18, TypeScript, React Router. No mock data in the app; every figure comes from a real endpoint.
Anything the backend cannot do yet is shown as an explicit notice and listed in [`docs/BACKEND_GAPS.md`](docs/BACKEND_GAPS.md).

## Install and run

Requirements: Node 20+, and a running GEPER API (see "Local backend").

```bash
npm ci
GEPER_API_URL=http://localhost:8000 npm run dev      # http://localhost:5173/app/
npm test                                              # unit tests (fetch stubbed — not integration)
npm run build                                         # type-check + production bundle in dist/
```

## Local backend (real, for development and testing)

`scripts/dev-backend/` builds a throwaway PostgreSQL 16 + the real API from a checkout of the backend, seeds two
organisations (roles, patients, consent, orders, a sample, patient portal logins) and writes throwaway credentials and
TOTP secrets outside the repository. See `scripts/dev-backend/README.md`.

```bash
scripts/dev-backend/setup.sh && scripts/dev-backend/start.sh
npm run test:integration                              # live API tests (real TOTP, no mocks)
npm run dev &  PLAYWRIGHT_PATH="$(npm root -g)/playwright" npm run test:e2e   # real browser, screenshots in docs/screenshots
```

> Do **not** run the backend's own test-suite against the same PostgreSQL cluster as a live dev backend: it resets
> cluster-wide role passwords (this took the dev API down once). Use a disposable cluster. See `docs/TESTING_AND_ACCEPTANCE.md`.

## Same-origin requirement (important)

The API's session cookies are `Secure; SameSite=Strict` (staff `Path=/`, patient `Path=/portal`) and state-changing
requests are refused unless `Origin` matches `Host` (or is in `CLINICAL_ALLOWED_ORIGINS`). The UI must therefore be
served from the **same origin** as the API.

## Deploying

1. `npm run build` → static files in `dist/` (base path `/app/`).
2. One reverse proxy (TLS terminated there; cookies are `Secure`) that
   * serves `dist/` at `/app/` with SPA fallback to `/app/index.html`, and
   * forwards `/auth /clinic /admin /portal /lab /review /exceptions` (and `/healthz /readyz` if desired) to the API
     **preserving the `Host` header**. A prefix missing from this list is answered by the proxy and the UI breaks.
3. If the UI is on a different host name than the API, add the UI origin to the API's `CLINICAL_ALLOWED_ORIGINS`
   (cookies are `SameSite=Strict`, so the two must still be the same *site*).
4. **Patient data headers** (the API sends none today): `Cache-Control: no-store` on `/portal/*` and `/auth/*`, `X-Content-Type-Options`, `Referrer-Policy`, frame and CSP headers — see `docs/PATIENT_PORTAL_FINAL_QA.md` §4. Run `npm run verify:dist` after every build.
5. Optional but recommended: apply `docs/backend-patches/0001-*.patch` (role/capability read + patient-login status)
   to your backend build — **through that repository's own review process**. Without it the UI still works: it shows
   every area and relies on the server's 403s.

## Patient portal QA

```bash
npm run test:e2e:portal      # 143 real-browser checks, 4 widths
npm run test:e2e:portal-qa   # axe, keyboard/focus, password change, fault-injection (BROWSER=firefox|webkit where installed)
```
See `docs/PATIENT_PORTAL_FINAL_QA.md`, `PATIENT_PORTAL_TESTING.md`, `PATIENT_PORTAL_ACCEPTANCE.md`.

## Deployment preparation (proxy, headers, staging)

The repositories do **not** identify the real reverse proxy; read `docs/PATIENT_PORTAL_DEPLOYMENT_ARCHITECTURE.md` first, then `PATIENT_PORTAL_PROXY_SECURITY.md`
(reference nginx and Caddy configs in `deploy/proxy/`, templates only), `PATIENT_PORTAL_STAGING_CHECKLIST.md` and `PATIENT_PORTAL_GO_LIVE_READINESS.md`.
`npm run check:proxy -- --base https://<host>` verifies the **observed** headers of a deployment (see its header comment); `npm run standin:nginx -- start` runs a local test proxy.

## Documentation

`docs/` — `FRONTEND_ARCHITECTURE`, `BACKEND_API_MAPPING`, `ROLE_PERMISSION_MATRIX`, `HOSPITAL_WORKFLOW`, `PATIENT_PORTAL`,
`GENOMIC_INTERPRETATION_UI`, `REPORT_GOVERNANCE_UI`, `TESTING_AND_ACCEPTANCE`, `BACKEND_GAPS`, `PHASE0_AUDIT`.

## Honest scope

Built on real routes: staff login, patient directory/registration/profile, consent record/withdraw/history, orders, laboratory
accession and QC (failed QC always shown as failed), report status by ID, staff/organisation/audit administration, patient
portal. **Not built, because the backend has no contract**: report approval queue/list, interpretation & evidence,
variant classification, sample rejection/QC history, dashboard aggregates beyond real totals, patient charts, portal
consent management, notifications, patient report download, demographic editing.
