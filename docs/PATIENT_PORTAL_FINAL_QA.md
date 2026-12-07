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
