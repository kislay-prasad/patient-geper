# Patient portal — testing

| Layer | Location | Backend | Real integration? |
|---|---|---|---|
| Unit (view model, API-client quirk, components) | `src/__tests__` — 39 tests | `fetch` stubbed where needed | **No** — isolated logic only; never reported as integration |
| Live API integration | `tests/integration/portal.test.ts` (+ `auth.test.ts`) — whole suite 76 pass / 10 skipped | **real** API + PostgreSQL, real patient sessions | **Yes** |
| Real browser | `tests/e2e/portal.mjs` — **143 checks**, 4 viewports | Chromium → Vite → **real** API | **Yes** |

## Results (final QA run — see FINAL_QA §3 for the full table)
`tsc` clean · unit **39/39** · integration **76 passed, 10 skipped** (the skipped 10 test an optional backend patch; unrelated to the portal) ·
portal browser **143/143** · QA browser **87/87** (dev server) and **87/87** (production build) · hospital/portal legacy browser **38/38** · `npm run build` + `verify:dist` OK. The integration suite was run repeatedly (idempotent, including a real password change).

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

---
## Final QA additions
| Layer | Command | What it adds | Real backend? |
|---|---|---|---|
| QA browser suite | `npm run test:e2e:portal-qa` | axe-core on login + 10 pages × 4 widths; page titles; focus/announcement after navigation; layout facts (max width, mobile nav height, timeline scale, 200 % text); dialog keyboard behaviour; **real password change in the browser** on the throwaway login (Rohan Iyer) and back; empty state; headers recorded | **yes** (real backend, real cookies) |
| …same suite, **FAULT-INJECTION sections** | (same) | `page.route` aborts *one* request (`/portal/me/trends`, then `/portal/logout`) to prove failure handling; the follow-up checks (e.g. the server session was still live) use real requests | UI behaviour only — **not** counted as backend integration |
| Hostile-input API tests | `npm run test:integration` | SQL-ish/traversal/huge ids, malformed/oversized/wrong-type login and password bodies, wrong methods → never ≥500, no internals; non-enumerating login errors; header recording | **yes** |
| Production-build verifier | `npm run build && npm run verify:dist` | no loopback/dev credential/source map/console call/external URL in `dist/`; `/app/` base; sizes | n/a (static) |
| Performance probe | `node scripts/measure-portal-performance.mjs` (needs `vite preview --port 4173`) | bytes, API calls per page and per click, cold timings, slow-mobile profile | **yes** |

Run the QA suite against the production build: `npx vite preview --port 4173 --host 127.0.0.1` and `UI=http://127.0.0.1:4173 npm run test:e2e:portal-qa` (both use the real backend through the preview proxy).

### Browser engines
Chromium only. Firefox and WebKit could not be installed (`cdn.playwright.dev` is blocked by the sandbox network policy, HTTP 403) — **not tested**.
`BROWSER=firefox npm run test:e2e:portal-qa` / `BROWSER=webkit …` (and `portal.mjs`) will run where those engines are installed.

### Honesty notes (unchanged and new)
* Release-side report rows remain SQL-seeded (see above); the portal read path is real.
* The throwaway login's password is toggled between two fixed values by the integration test and the QA suite; both detect which is current, so either may run first.
* The legacy hospital browser suite was re-run only to check that shared-file edits (`main.tsx` import order, `PatientLayout`, `PortalLogin`) did not regress staff screens: 38/38. Its screenshots were discarded (not committed).
* Not covered: screen readers, Firefox/WebKit, real mobile devices, load, and a real production reverse proxy.

---
## Reverse-proxy preparation additions
| Tool | What it does | Evidence level |
|---|---|---|
| `scripts/check-proxy-headers.mjs` (`npm run check:proxy`) | observes real HTTP responses of a deployed URL: TLS, redirect, headers per endpoint category, cookie attributes, no-CORS, caching, Origin protection, logout invalidation | run against the **bare backend** (FAIL, as expected), **nginx 1.24.0** and **Caddy 2.6.2** local stand-ins (185 PASS / 0 FAIL each), a mutation, and the production profile — **never against a real HTTPS host** |
| `scripts/proxy-standin/{nginx,caddy}-standin.sh` | private localhost proxy + self-signed cert in front of the dev backend and `dist/` | test harness only |
| `IGNORE_HTTPS_ERRORS=1`, `EXPECT_PROXY_HEADERS=1` (browser suites) | run the suites through an HTTPS stand-in; assert the browser receives `no-store`/nosniff/HSTS/CSP on patient data; fail on any CSP violation | local stand-in only |
Through both stand-ins with the strict CSP: `portal.mjs` 144/144 and `portal-qa.mjs` 90/90. Fresh direct runs: unit 39/39, integration 76 + 10 skipped, `portal.mjs` 144/144 (143 + the new CSP-violation check), `portal-qa.mjs` 88/88.
