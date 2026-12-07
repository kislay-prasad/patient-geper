# Testing and acceptance

Test layers and what each can honestly claim:

| Layer | Where | Backend | Counts as backend integration? |
|---|---|---|---|
| Unit / component | `src/__tests__` (vitest + jsdom) | `fetch` **stubbed** | **No** — isolated logic only |
| Live API integration | `tests/integration` (vitest, Node `fetch`) | **real** GEPER API + PostgreSQL, real TOTP | **Yes** |
| Real-browser E2E | `tests/e2e/browser.mjs` (Playwright/Chromium) | UI → Vite proxy → **real** API | **Yes** |
| Backend patch | `docs/backend-patches/*.patch` tests | real PostgreSQL | backend-side |

## Results (this branch)
| Suite | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm test` (unit) | **25 / 25** |
| `npm run test:integration`, stock backend `:8000` | **40 passed, 10 skipped** (the 10 test the patch endpoints; skipped when absent) |
| same, patched backend `:8001` | **50 / 50** |
| `node tests/e2e/browser.mjs`, stock backend | **38 / 38** |
| same, patched backend | **38 / 38** |
| Backend patch tests (`test_frontend_access_api.py`) + the census/structure guards it touches (w132, w139, w155, w157) | **13 / 13** and **172 / 172** on a throwaway database |
| Backend full suite | **not run to completion** — see "Cluster hazard" below. Do not claim it passed |

The integration suite is idempotent (two consecutive green runs) and cleans up the sessions it opens.

## What is verified against the real backend
* Staff login (real TOTP), cookie flags (`Secure; HttpOnly; SameSite=Strict; Path=/`), logout, expired/garbage session → 401.
* Credential failures indistinguishable (wrong password / no TOTP / unknown user / wrong org / staff e-mail on the portal).
* Account lockout after repeated failures (observed: 5 → `locked_until`), generic 401.
* Patient login/logout, portal data scoped to the patient; Patient A vs B isolation; a patient id parameter is ignored.
* **Session separation**: patient cookie/bearer refused by every staff route; staff cookie/bearer refused by every portal route.
* Origin/CSRF: foreign Origin, `Origin: null`, cross-site `Sec-Fetch-Site` → 403; the UI origin and API origin accepted; GETs unaffected.
* Tenant isolation: patient list, orders, users, profile reads, consent history, order cancellation, QC — other org's ids are refused identically to unknown ids.
* Role enforcement (403): Lab → patients; Orderer → admin/QC; Auditor → register; **Administrator → patients**.
* Registration (real validation: sex `M/F/O/U`), consent history shape, QC validation (400), password-change rejection keeps the session.
* Browser: real login forms (staff with TOTP; patient), all staff pages for Administrator/Orderer/Lab, portal pages, cross-org URL denial, mobile (390px) without horizontal scroll, sign-out and redirect, no uncaught page errors, **no unexpected 404/5xx API response during the whole run**.

## Findings produced by testing (all fixed or recorded)
1. **Dev proxy omitted `/lab`, `/review`, `/exceptions`** → browser calls 404'd. Fixed; the browser suite now fails on any unexpected 404/5xx.
2. **Unknown portal report id returns 401 on a valid session** → the UI would have signed the patient out. Fixed in `portal.report()`, unit-tested both ways.
3. **Silent per-login session cap** (generic 401) — recorded as BACKEND_GAPS #16; tests now log out.
4. **Lockout accumulates on shared fixture accounts** — tests use a dedicated account for negative cases and self-heal fixtures through the real Administrator API.
5. Administrator has no patient access (by backend design) — dashboard/pages explain per tile instead of a page-wide error.
6. Sidebar note wrapped mid-word; fixed.

## Cluster hazard (read before running backend tests)
The backend suite sets cluster-level role passwords and attempts `DROP ROLE clinical_*`. Run against the same
PostgreSQL as a live backend it **broke that backend** here (recovered by re-setting the role passwords). Run it only on a
dedicated disposable cluster, e.g. `docker run --rm -p 5433:5432 postgres:16` with `CLINICAL_TEST_DB_DISPOSABLE=1`.

## Reproduce
```bash
scripts/dev-backend/setup.sh && scripts/dev-backend/start.sh        # real backend on :8000 (throwaway credentials)
npm ci && npm test                                                    # unit
npm run test:integration                                              # live API
npm run dev &                                                         # UI on :5173 (proxy -> :8000)
PLAYWRIGHT_PATH="$(npm root -g)/playwright" node tests/e2e/browser.mjs   # real browser; screenshots in docs/screenshots
```
Patched backend: apply `docs/backend-patches/0001-*.patch` to a **copy** of the backend, start it on another port, run Vite with
`GEPER_API_URL=http://localhost:8001`, and `GEPER_UI_ORIGIN=<that vite origin> GEPER_API_URL=… npm run test:integration`.

## Acceptance (against the task's rules)
| Requirement | Status |
|---|---|
| Real backend, no mocks in production code | ✔ — mocks exist only in `src/__tests__` and are labelled |
| Staff/patient separation | ✔ verified live (API and browser) |
| Tenant isolation | ✔ verified live |
| Backend-authoritative roles | ✔ patch + honest fallback; ⚠ needs the patch for exact nav on a stock backend |
| Admin patient-login status API | ✔ designed, tested (13 backend tests + 10 live), **not pushed** |
| Lab: queue, accession, QC, failed QC | ✔ (no rejection/history/transitions: no API) |
| Genomics: evidence/classification | ✖ no API (BACKEND_GAPS #4) |
| Report approval queue/release/amendments | ◐ by-ID only; release/final need S3 (not testable here) |
| Patient graphs/consent/notifications | ✖ no patient-authorised API; no fake charts |
| Backend full suite | ✖ not completed (cluster hazard) |
