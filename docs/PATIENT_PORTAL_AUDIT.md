# Patient portal audit

Scope: the patient-facing portal only (`/app/portal/*`). Backend inspected: `clinical/portal_endpoints.py`, the models and
`DataAccess` readers they call, and the running API's `GET /openapi.json`. Every endpoint below was also called with a **real
patient session** (`tests/integration/portal.test.ts`). Nothing is assumed from documentation.

## 1. Backend endpoints available to a patient session (complete list: 8)
| Route | Auth | Response (verified live) | Notes |
|---|---|---|---|
| `POST /portal/login` `{org_id,email,password}` | none | 204 + `clinical_patient_session` (Secure, HttpOnly, SameSite=Strict, Path=/portal) | generic 401 for every failure (wrong password, wrong org, staff e-mail, locked, **session cap**) |
| `POST /portal/logout` | patient | 204; session dead server-side | allowed even when a password change is required |
| `POST /portal/password` `{current_password,new_password}` | patient | 204; **all sessions end** | wrong current password 400/401/403; weak new password 400/422 |
| `GET /portal/me` | patient | `{patient_id,name,dob,sex}` | **nothing else**: no address, phone, e-mail |
| `GET /portal/me/tests` | patient | `[{order_id,created_at,placed_at,cancelled_at,stages:[{stage,state}×6}]}]` | no test name, no priority, no `status` (deliberately: the stored order state is unreliable) |
| `GET /portal/me/reports` | patient | released reports `{report_id,order_id,released_at,is_retracted}` **or** a withdrawn notice item `{status:"withdrawn",report_id,released_at,withdrawn_at,notice}` | metadata only; no file |
| `GET /portal/me/reports/{id}` | patient | the same four fields; **410** + notice when withdrawn | unknown / not-yours id → **401** (generic) even on a valid session |
| `GET /portal/me/trends` | patient | `[{report_id,order_id,released_at,amends_report_id,superseded_by_report_id,is_retracted}]` | **a report series with amendment edges. It contains no measurements, values, units or reference ranges.** Withdrawn reports are excluded |

Stage vocabulary (backend constants): stages `order, sample, qc, analysis, review, report`; states `not_started, in_progress,
completed, failed, cancelled`. `sample` and `analysis` are never `in_progress`. A withdrawn report is not counted as a complete `report` stage.

## 2. Backend endpoints MISSING (confirmed 404 with a patient session; see PATIENT_PORTAL_BACKEND_GAPS.md)
consent read / history / withdraw · notifications · clinical measurements / results · contact details · single-test detail ·
report document view or download (`/download`, `/document`, `/file`, `/pdf`) · test name · priority.

## 3. Existing frontend before this work
Routes: login, dashboard (3 counts + latest report), profile (identity + internal patient id), tests (six-stage tracker), reports
(table + detail with 410 and amendment links), timeline (list), settings (shared password form). Separate patient session provider; realm-scoped
401; no patient id in any portal URL; the 401-on-valid-session quirk on report detail already handled.

## 4. Gaps found in the existing frontend (and what was done)
| Gap | Resolution |
|---|---|
| Dashboard lacked total tests, completed, recent activity, per-test progress, alerts | rebuilt from real fields only |
| Profile showed the internal patient id; no contact/security sections | id removed; honest "not shown" contact card; security card |
| Tests: no filters, no detail page, full order ids shown | filters with counts, detail page, short references |
| Reports: full ids, no version history, no explicit unavailable-download state | short refs, amendment/superseded history, explicit state |
| "Timeline" was a list | accessible SVG timeline of real dates + data table; measurements declared unavailable |
| No consent/notification statement | Privacy page with honest unavailable states |
| Password change had no confirmation | portal-specific form with confirmation dialog (shared form left untouched for the hospital page) |
| Responsive: only coarse breakpoint | verified at 390/768/1024/1440 (no horizontal overflow) |
| Generic login error did not mention the session cap | message extended |

## 5. Security considerations
* Cookie isolation by **Path** (`/portal` vs `/`): a patient cookie is never sent to staff routes and vice-versa; verified with cookie *and* bearer in both directions.
* No identifier supplied to `/portal/me*` (a `patient_id` query is ignored). The UI never calls a staff endpoint from the portal.
* Foreign report ids are indistinguishable from unknown ids (401, identical body); even the withdrawal notice of another patient is not reachable.
* A patient session cannot call `/review/*` or `/clinic/*` (401).
* Origin/CSRF: foreign Origin refused on `POST /portal/logout` and `/portal/password` (403).
* Internal identifiers: only short references are shown by default; the full id is revealed on request. Ids remain in URLs (browser history) because routes need them.
* No credentials in the browser console (asserted), cookie not readable from JS (asserted).
* Client-side checks (hiding links) are convenience only; every access decision is the server's.
* Backend-side risks recorded, not fixed here: silent per-login session cap (generic 401), unhandled `SessionExpired` → 500 on some **staff** routes under parallel requests (observed, cause unconfirmed).

## 6. Tests required (and where they live) — see PATIENT_PORTAL_TESTING.md
login/logout, session isolation, dashboard/tests/reports/detail/trends API integration, invalid report id, session expiry, cross-patient denial,
responsive layouts at four widths, real-browser E2E against the real backend, unit tests of the view model.
