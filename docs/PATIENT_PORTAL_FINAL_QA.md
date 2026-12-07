# Patient portal — final QA and production hardening

Scope: the patient portal only (`/app/portal/*`). Baseline: commit `039e02e`. This document is written in
three parts: **1. audit (written before any code change)**, **2. fixes**, **3. results**. Sections 2–3 are
filled in below the audit as the work proceeds.

## 1. Audit (findings at `039e02e`, before any change)

Inspected: all of `src/pages/portal/*` (Dashboard, Tests, Reports, History, Account, model, parts, css), the portal
login (`PortalLogin` in `src/pages/Login.tsx`), `PatientGate`/`PatientLayout`, `services/portal.ts`,
`services/api-client.ts`, `services/auth-context.tsx`, shared `ui.tsx`, `styles.css`, `index.html`, `vite.config.ts`,
the production bundle, the README deployment notes, and the live behaviour of every page in Chromium against the
real backend (axe-core, request counting, header inspection, keyboard probing, 200 % text, screenshots).

Severity: **H** = patient-safety or security relevant, **M** = real defect, **L** = polish/maintainability.

| # | Sev | Area | Finding (evidence) |
|---|---|---|---|
| F1 | H | Correctness / safety | Report status depends on `/portal/me/trends` (superseded / amended edges) but five pages call `portal.trends().catch(() => [])`. If that one request fails, a **superseded or amended report is shown as plain "Released / Current" with no warning and no retry**. |
| F2 | M | CSS | `portal.css` is imported before `styles.css`, so equal-specificity overrides lose. Measured: `.p-shell` max-width is 900 px not the intended 1040 px; `.p-nav` wraps (3 rows at 390 px, "Settings" alone) instead of the designed single row. |
| F3 | M | Accessibility | `ConfirmDialog` (password change) does not trap focus: after opening, one Tab moves focus to the page behind it ("Skip to content", "Sign out", nav). Verified in Chromium. The component is shared with the hospital UI. |
| F4 | M | Accessibility | Page title is "GEPER Clinical Platform" on every portal page; nothing announces a route change; after SPA navigation focus stays on the clicked nav link (verified: `document.activeElement` = `A.active`). Screen-reader users are not told the page changed. |
| F5 | M | Accessibility (axe) | `color-contrast` **serious** ×18 on My tests: tracker "pending" step text (`#6b7a87` on near-white) is below 4.5:1. |
| F6 | L | Accessibility (axe) | `landmark-unique`: test cards are `<section aria-label="Test ordered <date>">`; two tests ordered on the same day give two identically named landmarks. Every `SectionCard` is also a named landmark (noise). |
| F7 | L | Accessibility (axe) | Portal login has no `<main>` (`landmark-one-main`, `region`). |
| F8 | M | UX / visual | History timeline text is ~6 px on a 390 px phone (fixed 720-unit SVG scaled down). Unreadable. |
| F9 | M | UX | After a password change the patient lands on the login page with no explanation: `state.passwordChanged` is set but `PortalLogin` never reads it. |
| F10 | M | Security / honesty | If the logout request fails (network), the UI signs the patient out locally and says nothing, although the server session (HttpOnly cookie, not clearable by JS) is still live. On a shared device this is misleading. |
| F11 | L | UX | Several tests ordered the same day read "Test ordered 7 Dec 2026" ×4 on the dashboard and activity list; they are indistinguishable except by badge. |
| F12 | L | Performance | `My details` fetches `/portal/me` again although the session provider already holds it (measured on the production build: 2 requests). All other pages make the minimum calls (no duplicates in the production build; the doubled calls seen on the dev server are React StrictMode only). |
| F13 | L | Maintainability | Duplicated logic: `portal.trends().catch(() => [])` ×5; tone mapping `s.tone === "info" ? "neutral" : s.tone` ×4; Dashboard builds fake `released_at` fields to reuse `newestFirst`. |
| F14 | M | Security (deployment) | No `/portal/*` response carries `Cache-Control`, `X-Content-Type-Options`, CSP, `X-Frame-Options` or HSTS (measured on live responses). Patient data without `no-store` can be kept by browser/back-forward cache and intermediaries. Not fixable in the SPA, **not changed in the backend (out of scope)**: becomes a deployment requirement (reverse proxy) and gap #14. |
| F15 | L | Compatibility | Firefox and WebKit cannot be installed here (browser download refused by the sandbox proxy); only Chromium can be tested. Recorded honestly in the testing doc. |

### Checked and found sound (no change needed)
* Realm isolation: a staff session is refused by all `/portal/*`, a patient session by all staff routes (existing live tests, re-run fresh below); the SPA keeps two independent session providers.
* No patient/org/report id is ever *sent* to a `/portal/me*` route other than the report id the patient themselves opened; malformed ids are rejected client-side (no request); unknown/foreign ids are a generic "not found" and do not sign the patient out (`portal.report()` re-checks `/portal/me`).
* Session expiry → one 401 event → login page with an "expired" notice. Logout is server-side. Cookie flags `HttpOnly; Secure; SameSite=Strict; Path=/portal`.
* No `console.*` / `debugger` anywhere in `src`; the browser console was empty in the 143-check run.
* Production bundle: no `localhost`/`127.0.0.1` string; `GEPER_API_URL` is read only by the Vite dev/preview proxy and never embedded in `dist`. 298 kB JS (87 kB gzip), 14.5 kB CSS, no images, no chart/UI library, no code in `src` that is unused (`tsc --noUnusedLocals` clean; every `model.ts`/`parts.tsx` export is referenced).
* Backend gaps (download, measurements, consent, notifications, contact, test name/priority) remain honest "unavailable" states; no fabricated data.

## 2. Fixes made (all in portal code; no hospital page, clinical page or backend file touched)

| Finding | Fix | Verified by |
|---|---|---|
| F1 | New `useVersionInfo()` (`pages/portal/data.ts`) replaces the five `.catch(() => [])`. Dashboard, My tests (detail), My reports, report detail and History show a `VersionInfoWarning` ("…a report may be shown as current when a newer version exists") with **Try again** when `/portal/me/trends` fails. A 401 still signs the patient out. | QA suite: fault-injection on 5 pages + recovery; unit test |
| F2 | `main.tsx` imports `styles.css` before the app, so portal overrides win. Nav now wraps into ≤2 compact rows on phones (a scrolling nav hides items). | QA: max-width 1040 px; mobile nav ≤110 px, no scroll |
| F3 | Password confirmation is now a native `<dialog>` (`PortalConfirm`): browser-enforced focus containment, inert background, Escape, focus returned to the opener. Shared `ConfirmDialog` left unchanged (hospital). | QA: Tab/Shift+Tab never reach the page behind; Escape; focus return |
| F4 | `usePageTitle()` on every portal page + login (`"<Page> – GEPER Patient Portal"`); after in-app navigation focus moves to `<main>` and a polite live region announces the new title. | QA: 10 titles, focus on `#main`, live region text |
| F5 | Pending-step text colour `#6b7a87 → #4f5e6b` (portal-scoped override). | axe: zero `color-contrast` violations |
| F6 | Removed the duplicate/over-eager `aria-label` landmarks from test cards and `SectionCard` (headings give the structure). | axe: zero `landmark-unique` |
| F7 | Portal login wrapped in `<main>`. Only the `PortalLogin` function in `Login.tsx` changed; the staff login is byte-identical. | axe on login |
| F8 | Timeline draws in real pixels (width follows its container via `ResizeObserver`), labels stay ~12 px. | QA: scale 0.95–1.05 at 390 px; screenshot |
| F9 | Login page now says "Your password was changed and you were signed out…". | QA: real password change in the browser |
| F10 | A logout that fails for any reason other than 401 now shows "Sign-out not confirmed…" on the login page. | QA fault-injection: server session proven still live |
| F11 | Dashboard test list and recent-activity rows carry the short reference (`· ref 1A2B3C4D`). | unit test + screenshots |
| F12 | `My details` reads the session user (no second `/portal/me`). | measured: 0 extra calls |
| F13 | `progressTone()` helper; dashboard no longer fabricates a `released_at` field. | tsc, unit test |
| F14 | **Not fixable in the SPA / out of scope for the backend** → production requirement + gap #14 + test that records the headers. | integration + QA `INFO` line |
| F15 | Not fixable here (see §3.3). | — |

Also added: `scripts/verify-production-build.mjs` (`npm run verify:dist`), `scripts/measure-portal-performance.mjs`,
`tests/e2e/portal-qa.mjs` (`npm run test:e2e:portal-qa`), `src/__tests__/portal-parts.test.tsx`, six live "error bodies reveal nothing" tests, and `BROWSER=` engine selection.
Dev-dependency added: `axe-core` (accessibility test only; not in the production bundle).

## 3. Results (fresh runs after the last code change)

| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `npm run build` + `npm run verify:dist` | OK; 294 kB JS (86 kB gzip), 14.9 kB CSS; no localhost / dev credential / source map / console call / external URL |
| Unit tests | **39 / 39** (36 baseline + 3 new) |
| Live API integration | **76 passed, 10 skipped** (70 baseline + 6 new; the 10 skipped need the optional backend patch) |
| Portal browser suite (`portal.mjs`), Chromium, dev server | **143 / 143** |
| QA browser suite (`portal-qa.mjs`), Chromium, dev server | **87 / 87** |
| QA browser suite, Chromium, **production build** (`vite preview`) | **87 / 87**, console warnings/errors: 0 |
| Hospital + portal legacy browser suite (`browser.mjs`) — regression check of shared files | 38 / 38 (the intermittent backend 500 of gap #13 did not occur in this run) |

### 3.1 Browser coverage
| Engine | Run? | Why |
|---|---|---|
| Chromium (Playwright build 1243) | **yes**, all suites, desktop + 390/768/1024/1440 px | installed |
| Firefox | **no** | `playwright install firefox` → 403, the sandbox network policy blocks `cdn.playwright.dev`; no system Firefox |
| WebKit | **no** | same |
The suites accept `BROWSER=firefox|webkit` and are ready to run where the engines exist. **Cross-browser compatibility is therefore unverified.** Mobile is Chromium viewport emulation, not a real phone.

### 3.2 Accessibility
* **Automated (axe-core 4.x, wcag2a/2aa/21a/21aa/22aa + best-practice):** login + 10 portal pages × 4 widths (= 41 page/size runs): **zero violations** after the fixes. Before: 1 serious (colour contrast ×18), 3 moderate.
* **Keyboard (tested):** skip link, nav, filter chips (`aria-pressed`), timeline markers (focusable, Enter), dialog containment/Escape/focus return, focus placement after navigation.
* **Text scaling (tested):** 200 % root font at 390 px — no horizontal overflow on 6 pages.
* **Not tested / limitations — do not read as compatibility claims:** **no screen reader (NVDA, JAWS, VoiceOver, TalkBack) was run**; the live-region announcement is verified only as DOM text. axe cannot judge reading order, meaningful link text in context, or whether the timeline is *understandable*; the timeline's colour-only marker encoding is backed by the "All events" table (text equivalent) but marker shapes are identical. No Windows high-contrast / forced-colours test. Contrast was checked by axe only for rendered states (not for every error state).

### 3.3 Security and privacy findings
Re-verified live this session (integration + browser): staff session refused by portal routes and patient session by staff routes (`/auth/me`, `/clinic/*`, `/admin/*`, `/lab/*`, `/review/*`); Patient A ↔ Patient B and cross-organisation denial symmetric, no leak even of a withdrawal notice; no id is supplied to `/portal/me*` except the report id the patient opened; invalid/foreign id → "not found" **without sign-out**; malformed id never sent; expired session → login with notice; logout ends the server session (proven by a real request after it); password change ends the session, old password dead, new works; wrong current password keeps the session; foreign `Origin` refused on logout/password; cookies `HttpOnly; Secure; SameSite=Strict; Path=/portal`; console free of secrets; **hostile and malformed input to `/portal/*` (SQL-ish ids, traversal, null bytes, 100 kB bodies, wrong types, non-JSON) never returns ≥500 or any database / filesystem / S3 / framework detail**; login errors identical for unknown org / unknown email / wrong password; no S3 path, bucket or credential anywhere in responses or the bundle.

| Severity | Finding | Status |
|---|---|---|
| High | none open | — |
| Medium | **No `Cache-Control: no-store` or security headers on patient data** (F14, gap #14) | **open — a proxy responsibility by design (AUTH-11); reference config and an automated checker now exist (`PROXY_SECURITY`), but nothing is verified on a real environment** |
| Low | `/portal/me` returns the internal `patient_id` (gap #15) | open, backend; the UI never uses it |
| Low | Silent session cap, lockout ≈ wrong password (gaps #11, #12) | open, backend, by design |

Not weakened: no backend or auth control was relaxed for any test; the UI still performs no client-side-only access control (every protected view fetches and the server decides).

### 3.4 Performance findings (production build, real backend, Chromium)
* JS 86 kB gzip + CSS 4 kB gzip; no images, no chart library (hand-written SVG), no runtime dependency beyond React and React Router.
* Cold load, unthrottled: content ready 85–250 ms. **Slow-mobile profile (4× CPU, 1.6 Mbit/s, 150 ms RTT): FCP ≈ 1.1 s, content ready 1.1–1.8 s.**
* API calls per cold page: dashboard 4, tests 2, report 3, history 4 — each one needed; **no duplicates** (the doubled calls seen on the dev server are React StrictMode only and do not exist in the build). `My details`, `Privacy`, `Settings` make 0 calls after sign-in (after F12).
* Not optimised on purpose: (a) lists are re-fetched on each visit — a patient's report status must not be stale; (b) the hospital pages are in the same bundle (more than half of the page source) and *could* be lazy-loaded for a ~15 kB gzip saving, but that means changing how staff routes load — out of scope, recorded as an option.

## 4. Production deployment requirements (verified where marked)
1. **Same origin.** Serve `dist/` at `/app/` and proxy `/auth /clinic /admin /portal /lab /review /exceptions` to the API **preserving `Host`** (a missing prefix 404s at the proxy). Verified in dev through Vite and through `vite preview`; production proxy itself **not** tested here (no proxy available, no deployment authorised).
2. **HTTPS only.** Cookies are `Secure`; a browser will not return them over plain HTTP on a real hostname (Chromium relaxes this for `localhost`/`127.0.0.1`, other engines may not — untested). Add HSTS at the proxy.
3. **Headers the proxy must add** (gap #14 — by the backend's own founder decision AUTH-11 the API sets none of them; see `PATIENT_PORTAL_PROXY_SECURITY.md` for the full, tested configuration and `PATIENT_PORTAL_DEPLOYMENT_ARCHITECTURE.md` for what is and is not known about the real proxy): on `/portal/*` and `/auth/*`: `Cache-Control: no-store`; everywhere: `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `X-Frame-Options: DENY` (or CSP `frame-ancestors 'none'`), and a CSP such as `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`. The build uses no inline scripts/styles except React `style` attributes (progress bars, chart), so `style-src` may need `'unsafe-inline'` or `style-src-attr 'unsafe-inline'` — **untested; trial it in a staging proxy**.
4. **Cache policy for static files:** `/app/assets/*` are content-hashed (`immutable`, long max-age); `/app/index.html` `no-cache`.
5. **`GEPER_API_URL`** is a dev/preview-proxy variable only: it is not embedded in `dist/` (`npm run verify:dist` enforces this, together with no loopback address, dev credential, source map or console logging). The production bundle contains **no API URL at all** — it calls same-origin relative paths.
6. **Build in CI:** `npm ci && npm run build && npm run verify:dist` (fails on any of the above).
7. **API side:** `CLINICAL_ALLOWED_ORIGINS` only if the UI host differs from the API host (still same *site*); keep `CLINICAL_ENABLE_DOCS` off; do not set the dev-only relaxed login rate limit (`CLINICAL_LOGIN_MAX_ATTEMPTS_PER_WINDOW=1000` is in `scripts/dev-backend/start.sh` for tests only). Patient accounts/organisation ids are issued by the hospital.
8. **Not authorised / not done:** no deployment, no production data, no production credentials were used.

## 5. Remaining limitations
Backend gaps 1–15 (download, measurements, consent, notifications, contact, test name/priority, headers…); Firefox/WebKit/real devices/screen readers untested; the released-report fixtures are SQL-seeded (see TESTING); React Router v6 "future flag" warnings appear in the dev build console only (they are absent from the production build); `PATIENT_PORTAL_BACKEND_GAPS.md` updated only for the two new pieces of evidence (#14, #15).


## 6. Addendum (reverse-proxy preparation)
The QA suite's "response headers as received by the browser" INFO line (§3.1–3.3) was **defective until this addendum**: after a client-side login `waitForLoadState('networkidle')` returns immediately, so it never saw the response and printed `(none)` whatever the headers were. It now waits for the specific response and asserts when `EXPECT_PROXY_HEADERS=1`. The header finding itself was established independently (per-request header probe, `curl`, and now `scripts/check-proxy-headers.mjs` against the bare backend) and stands. Gap #14 is a proxy requirement by design, not a backend defect: see `PATIENT_PORTAL_PROXY_SECURITY.md`, `PATIENT_PORTAL_DEPLOYMENT_ARCHITECTURE.md`, `PATIENT_PORTAL_STAGING_CHECKLIST.md`, `PATIENT_PORTAL_GO_LIVE_READINESS.md`.
