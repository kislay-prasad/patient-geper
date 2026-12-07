# Patient portal — go-live readiness

**Verdict: NOT ready for production.** The application is feature-complete for what the backend supports and heavily tested **locally**; what
stands between it and go-live is almost entirely **environment verification that has not happened** (a real HTTPS staging deployment with a
header-adding proxy, other browsers, screen readers) plus **backend dependencies** that cap the feature set. No claim below goes beyond its evidence.

Labels: **VERIFIED** = observed in a test run, evidence named · **CONFIGURED, NOT VERIFIED** = written/prepared, never observed in a real environment · **NOT IMPLEMENTED** · **NOT TESTED**.
Date of the runs cited: 2026-12-07, frontend branch `claude/epic-wright-i6c7k4`, backend `29eac0c` (read-only, unmodified).

## 1. Current implementation status
| Area | Status |
|---|---|
| Sign-in / sign-out / expiry / password change, separate patient session | **VERIFIED** (live API + real browser, local) |
| Home, My tests (six backend stages), test detail, My reports, report detail + history, History timeline, My details, Privacy, Settings | **VERIFIED** locally against the real backend with seeded synthetic data (release-side rows SQL-seeded — see TESTING) |
| Failure handling (version-info failure, unconfirmed logout, invalid/foreign ids, session expiry) | **VERIFIED** (fault-injection ones are UI-behaviour tests, not backend integration) |
| Report document download; measurement trends; consent; notifications; contact details; test name/priority | **NOT IMPLEMENTED — backend provides no patient API** (gaps 1–6); honest "unavailable" states shown |

## 2. Automated test evidence (fresh run, this session)
| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `npm run build` + `npm run verify:dist` (now also rejects inline script/style/handlers) | OK — 294 kB JS / 86 kB gzip, no dev URL, credential, source map, console call or inline code |
| Unit tests | **39 / 39** (isolated logic; not integration) |
| Live API integration (real backend; includes hostile-input and no-enumeration tests) | **76 passed, 10 skipped** (optional-patch tests) |
| Portal real-browser suite, Chromium, dev server → real backend | **144 / 144** |
| QA real-browser suite (axe, keyboard, real password change, fault-injection), same | **88 / 88** |
| Both browser suites through the **local HTTPS stand-ins** with the strict CSP (nginx 1.24.0; Caddy 2.6.2) | **144/144 and 90/90 through each**, 0 CSP violations (`localStandIn`: self-signed, localhost — **not staging**) |
| `check-proxy-headers.mjs` against the same stand-ins | **185 PASS / 0 FAIL / 2 WARN / 3 SKIP** each; negative control (bare backend) FAIL; mutation test FAIL; production profile vs staging HSTS FAIL |
No backend suite was run (it is destructive on shared clusters). Nothing was run against a staging or production host.

## 3. Proxy configuration requirements — **CONFIGURED, NOT VERIFIED**
The proxy product is **unknown** (see DEPLOYMENT_ARCHITECTURE). Reference configuration exists for nginx (primary; the backend team's verified product) and Caddy, plus untested guidance for a CDN in front. Requirements: same origin; `Host` preserved with port; `X-Forwarded-For` overwritten; Set-Cookie untouched; no CORS; API reachable only via the proxy; unknown Host refused; body limit; log redaction; health restricted — PROXY_SECURITY §1.3. **Never observed on the hospital's proxy or any real HTTPS host.**

## 4. Security-header requirements — **NOT MET in any real environment; CONFIGURED, NOT VERIFIED in templates**
By the backend's design (AUTH-11) the API sends **none** of `Cache-Control: no-store` (on patient routes), `X-Content-Type-Options`, `Strict-Transport-Security`, `X-Frame-Options`; the proxy must. Observed absent on the dev backend and dev server (checker negative control). Templates set the full list (PROXY_SECURITY §1) and pass the checker on local stand-ins. **Until the checker passes on the real HTTPS staging URL this is open.**

## 5. HTTPS staging requirements — **NOT TESTED**
Real certificate chain, TLS versions, HTTP→HTTPS redirect, HSTS ramp, `Secure`/`SameSite=Strict` cookie behaviour on a real host name, same-origin serving of `dist/`, Origin check through the real proxy, `X-Forwarded-For` attribution, API not directly reachable — all in STAGING_CHECKLIST §1–4. (Local runs used `http://127.0.0.1`/`localhost`, where browsers relax `Secure`.)

## 6. Browser compatibility — **Chromium VERIFIED locally; Firefox and WebKit NOT TESTED**
Firefox and WebKit could not be installed in the sandbox (`cdn.playwright.dev` blocked); the suites accept `BROWSER=firefox|webkit`. Needed: Chromium, Firefox, Safari/WebKit (macOS **and iOS**: `Secure`/`SameSite=Strict` cookies, native `<dialog>`), Android Chrome, on a real HTTPS staging host. Mobile so far is Chromium viewport emulation only.

## 7. Screen-reader testing — **NOT TESTED**
axe-core reports 0 violations at four widths and keyboard/focus/title/live-region behaviour is verified, but **no screen reader has been run**. Required before go-live: NVDA (Windows), VoiceOver (macOS, iOS), TalkBack (Android) over sign-in, Home, tracker, report detail, the password dialog, route-change announcements and the timeline table. Also not done: forced-colours/high-contrast, a formal WCAG audit, usability testing with patients.

## 8. Remaining backend gaps (`PATIENT_PORTAL_BACKEND_GAPS.md`)
Download (1), measurements (2), consent (3), notifications (4), contact (5), test name/priority (6), single-test endpoint (7), stage timestamps (8), withdrawn→test link (9), 401-for-not-found (10), silent session cap (11), lockout indistinguishable (12), staff-side `SessionExpired`→500 (13), `patient_id` in `/portal/me` (15). Gap #14 is **reclassified**: not a backend defect but a proxy requirement by founder decision AUTH-11 (§4). Also flagged for the backend owners: the `__Host-` cookie statement in `origin_guard.py`'s docstring contradicts the code; `CLINICAL_ALLOWED_ORIGINS` is not passed through `docker-compose.clinical.yml` for the tenant API.

## 9. Known limitations
Released-report fixtures were SQL-seeded in development; the browser suites are coupled to the dev fixture files (not runnable on staging as they are); login throttling is per process and per client address; the React Router v6 "future flag" warnings exist in dev builds only; the stand-in proxies tested only what the checker and the two browser suites exercise.

## 10. Exact go-live blockers
| # | Blocker | Owner | Closed by |
|---|---|---|---|
| **B1** | The reverse proxy / CDN / static host is **not identified**; no deployment exists | deployer | decisions 0.1–0.3 of the staging checklist |
| **B2** | Security headers (`Cache-Control: no-store` on patient data, nosniff, HSTS, frame protection, CSP) are **not set by any real environment** | proxy owner | `check-proxy-headers.mjs` = 0 FAIL on the **real HTTPS staging URL** (checklist 2.1–2.2) |
| **B3** | No **HTTPS staging deployment** has been exercised: certificate, redirect, HSTS ramp, cookies on a real host, same-origin serving, Host/Origin through the real proxy | deployer | checklist §1–3 |
| **B4** | `X-Forwarded-For` / trusted-proxy attribution and "API reachable only via the proxy" unverified | proxy + DBA | checklist 1.6, 1.7, 2.4 |
| **B5** | **Firefox and Safari/WebKit (incl. iOS)** untested | QA | checklist 6.2–6.3 |
| **B6** | **Screen-reader** testing not done | QA/accessibility | checklist 6.4 |
| **B7** | Staging synthetic data and a staging run of workflows 3–5 (including QC-failed, cancelled, amended, withdrawn) not done | QA + DBA | checklist §3–5 |
| B8 | Product decisions: HSTS `includeSubDomains`/date, front-door redirect, proxy-level rate limit, CDN/WAF existence | founder/deployer | PROXY_SECURITY §2 |
| B9 | Capability scope accepted by the founder knowing that download/measurements/consent/notifications/contact are **absent** until the backend adds patient APIs | founder | written acceptance |
B1–B7 are **hard blockers**; B8–B9 are decisions. Closing them requires humans with infrastructure access — none can be completed from the repositories.
