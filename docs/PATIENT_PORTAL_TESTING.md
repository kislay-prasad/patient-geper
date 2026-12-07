# Patient portal — testing

| Layer | Location | Backend | Real integration? |
|---|---|---|---|
| Unit (view model, API-client quirk, components) | `src/__tests__` — 36 tests | `fetch` stubbed where needed | **No** — isolated logic only; never reported as integration |
| Live API integration | `tests/integration/portal.test.ts` (+ `auth.test.ts`) — whole suite 70 pass / 10 skipped | **real** API + PostgreSQL, real patient sessions | **Yes** |
| Real browser | `tests/e2e/portal.mjs` — **143 checks**, 4 viewports | Chromium → Vite → **real** API | **Yes** |

## Results (final run)
`tsc` clean · unit **36/36** · integration **70 passed, 10 skipped** (the skipped 10 test an optional backend patch; unrelated to the portal) ·
portal browser **143/143** · `npm run build` OK. The integration suite was run repeatedly (idempotent, including a real password change).

## What is covered
* **Login / logout**: real login form; wrong password message; cookie flags; logout ends the session *server-side* (replayed cookie → 401); only the scoped patient cookie is ever set; none on failure.
* **Session isolation**: patient cookie/bearer refused by staff routes (`/auth/me`, `/clinic/*`, `/review/*`, `/admin/*`, `/lab/*`) and staff cookie/bearer by portal routes; a patient browsing to the hospital area is sent to staff login with no data.
* **Dashboard / test list / test detail / report list / report detail / trends**: exact response key sets; stage vocabulary; real seeded states (failed QC, cancelled, in progress, reported, withdrawn order); counts on the page equal the data (5 tests · 2 in progress · 1 completed · 2 reports available — a withdrawn report is not counted).
* **Invalid ids**: malformed, unknown, and another patient's **real** report id → identical refusal, session intact, UI shows a not-found state; foreign/unknown test id → not found with no request.
* **Cross-patient / cross-organisation denial**: symmetric; the owner can read the very id that was refused to the other patient; not even a withdrawal notice leaks.
* **Session expiry**: session ended server-side while the SPA is open → next navigation redirects to login with "session expired"; a dead cookie reads nothing; expiry then re-login works.
* **CSRF/Origin**: foreign Origin refused on logout and password change; the refused logout does not end the session.
* **Password change**: confirmation dialog; cancel changes nothing; mismatch rejected; wrong current / weak new rejected keeping the session; and, on a **throwaway login**, a real change ends the session, the old password fails, the new works.
* **Privacy**: no password / cookie value in the console; cookie not readable from JS; no full internal identifier on list pages; no internal fields (hash, interpretation, reason, S3, priority…) in any response.
* **Missing capabilities**: 12 probes assert consent, notifications, measurements, contact, test detail and every report-download variant are **404** (the evidence behind BACKEND_GAPS), plus the OpenAPI portal route list is exactly the 8 documented routes.
* **Responsive**: 11 pages × {390, 768, 1024, 1440} px — renders the expected real content and has **no horizontal page overflow**; 44 screenshots in `docs/screenshots-portal/`.
* **Accessibility checks that are automated**: chart has an accessible name; markers are keyboard-focusable and Enter navigates; data table alternative present. Not covered: screen-reader testing and automated contrast tooling (manual review only).

## How the fixtures were made (read this)
`scripts/dev-backend/seed_portal.py` creates orders, samples and QC (failed / passed), a cancelled order **through the real HTTP API**.
Released reports are **inserted by SQL** as the database owner (release needs the S3 store and a two-person approval flow the dev backend lacks): reports, release events,
an amendment, a retraction, and one report in the other organisation. The portal's **read path is the real, unmodified backend code**, but the rows were not produced by the backend's own release writers.
The run documents are empty stubs; nothing clinical is invented.

## Disposable infrastructure
Only the **development** database was used, and only for additive fixtures and normal API calls. **No destructive backend test-suite was run for this work**
(an earlier session found that suite resets cluster-wide role passwords; it must only be run on a disposable cluster).

## Not tested / known limits
Real report downloads and measurements (no backend support); real consent/notification flows (none); S3-backed release; screen readers; Safari/Firefox (Chromium only); load/concurrency.
Observed backend flake outside this scope: intermittent 500 (`SessionExpired`) on staff routes in the hospital browser suite (gap 13); the portal suite never hit it.

## Run
```bash
scripts/dev-backend/setup.sh && scripts/dev-backend/start.sh
npm run test:integration                                   # also caches staff sessions used by the seeder
/home/user/geper-dev/venv/bin/python scripts/dev-backend/seed_portal.py   # once
npm run dev &
PLAYWRIGHT_PATH="$(npm root -g)/playwright" node tests/e2e/portal.mjs
```
