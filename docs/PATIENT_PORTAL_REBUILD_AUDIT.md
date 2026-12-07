# Patient Portal rebuild: repository audit

Audited 2026-12-07, before any code change.
Frontend: `kislay-prasad/patient-geper`, branch `patient-portal-only` at `8e399f1`.
Backend: `kislay-prasad/GEPER`, branch `master` at `29eac0c`.
Every statement below was read from source, not taken from earlier documentation.

## 1. Existing architecture

**Backend** (`clinical/`): FastAPI + PostgreSQL 16. Row-level security with separate database roles:
`clinical_auth` (verifies credentials, mints sessions), `clinical_web` (request handling, tenant bound from the
session token by the database), `clinical_worker`, `clinical_platform`. No middleware (`app.user_middleware == []` is
pinned by tests); cross-cutting rules are app-level dependencies (`origin_guard.require_same_origin`) and route classes.

**Frontend**: one Vite + React 18 + TypeScript SPA holding BOTH a hospital staff app (`/app/hospital/*`,
`/app/login`, `/app/activate`) and a patient portal (`/app/portal/*`). About half the source is staff-only.

**Local environment**: the containers on `:8000` are built from a different local worktree
(`C:\Users\kisla\geper-wt\p5-handoff-tests`, branch `fix/unlinked-audit-commit`), older than backend `master`.
They and their database volume are not modified, restarted or used by this rebuild.

## 2. Existing patient APIs

| Method and path | Purpose | Source |
|---|---|---|
| `POST /portal/login` | sign in, sets cookie | `auth_endpoints.py` |
| `POST /portal/logout` | end the calling session | `portal_endpoints.py` |
| `POST /portal/password` | change own password, ends the session | `credential_endpoints.py` |
| `GET /portal/me` | own record | `portal_endpoints.py` |
| `GET /portal/me/tests` | own orders with six derived stages | `portal_endpoints.py` |
| `GET /portal/me/reports` | own released reports (withdrawn ones become a notice item) | `portal_endpoints.py` |
| `GET /portal/me/reports/{report_id}` | one released report; 410 when withdrawn | `portal_endpoints.py` |
| `GET /portal/me/trends` | released reports as a series with amendment edges | `portal_endpoints.py` |
| `GET /portal/me/genome/chromosomes[/{name}]` | off by default; serves static reference data only | `genome_endpoints.py` |

`/portal/me/trends` is **report amendment history, not clinical measurements**.

## 3. Request and response structures (before this rebuild)

```
POST /portal/login     {email, org_id (required UUID), password}     -> 204 + Set-Cookie | 401 | 429
POST /portal/password  {current_password, new_password}              -> 204 | 400 | 401 | 429
GET  /portal/me        {patient_id, name, dob, sex}
GET  /portal/me/tests  [{order_id, created_at, placed_at, cancelled_at, stages:[{stage, state}]}]
GET  /portal/me/reports        [{report_id, order_id, released_at, is_retracted}
                                | {status:"withdrawn", report_id, released_at, withdrawn_at, notice}]
GET  /portal/me/trends [{report_id, order_id, released_at, amends_report_id, superseded_by_report_id, is_retracted}]
```

Stages: `order, sample, qc, analysis, review, report`. States: `not_started, in_progress, completed, failed, cancelled`.
They are derived from row counts; `orders.state` is deliberately never exposed because its vocabulary is misleading.

A bad or foreign report id answers **401** (not 404) by design, so ids cannot be probed. A client must not treat that
as a lost session without re-checking `/portal/me`.

## 4. Authentication architecture

- bcrypt hashes; lockout after repeated failures; in-process per-source throttle (10/minute, per process);
  one generic refusal for every cause; dummy-hash timing equalisation; audit rows for failures and successes.
- Server-side sessions in `patient_sessions`; opaque token; absolute and idle expiry.
- Cookie `clinical_patient_session`: HttpOnly, Secure, SameSite=Strict, `Path=/portal`, session cookie.
- CSRF: SameSite plus Origin / `Sec-Fetch-Site` check on every state-changing request.
- `password_reset_required` makes every portal route except password change and logout answer
  403 `password_change_required`.
- Staff login already resolves the organisation from verified credentials (`DataAccess.login_resolving`), answering
  409 `organisation_choice_required` only after the password is proven. Patient login does not: it requires `org_id`.

## 5. Database relationships

```
organisations 1─* patients 1─0..1 patient_logins 1─* patient_sessions
patients 1─* consents
patients 1─* orders *─1 tests
orders 1─* samples 1─* sequencing_runs 1─* vcfs 1─* interpretations 1─* reports
reports 1─* release_events (consumer='patient_portal' means visible to the patient)
reports 1─0..1 report_retractions; reports *─* reports via amendments; reports 1─0..1 report_final_artifacts
```

`patient_logins` is unique on `(org_id, email)` (case-sensitive) and `(org_id, patient_id)`. **The same address can
exist in several organisations**, and two spellings differing only in case can exist inside one.

`patients` holds name, date of birth and sex only: no phone, address or contact e-mail.
`reports` has no content column. `report_final_artifacts` holds references to the signed JSON and PDFs in object storage.

## 6. Missing backend capabilities

| Need | Finding | Decision |
|---|---|---|
| Email + password login | requires `org_id` | **Implement** |
| Test name, event dates | stored (`tests.name`, `samples.received_at`, …), not served | **Implement** read route |
| Registered e-mail, hospital contact | stored, not served | **Implement** read route |
| Consent records | stored, not served; withdrawal is a staff act (`withdrawn_by` is a staff user) | **Implement read-only** |
| `Cache-Control: no-store` | not sent by the API | **Implement** |
| Report content / findings | no content column; raw `run_document` is unreviewed pipeline output | Not built |
| Report PDF download | signed PDFs exist but only staff routes serve them; they name the approver and list variants, both deliberately withheld from patients; `GEPER_CLINICAL_PLATFORM_SPEC.md` §16 recommends no patient access in v1 | **Not built: needs a clinical/legal decision** |
| Clinical measurements | no longitudinal measurement model | Not built; honest empty state |
| Profile editing | no patient update route | Not built |
| Consent withdrawal by patient | data model records a staff actor | Not built |
| Forgot password | no e-mail delivery or patient reset token; an Administrator reset exists | Not built; guidance shown |
| Notifications | no model | Not built |
| "Sign out everywhere", session list | not exposed | Not built |

## 7. Security limitations (pre-existing)

- Login and password-change throttles are in memory, per process, reset on restart.
- No patient second factor.
- Patient record and order reads are not audited (report reads are); the backend records this as an open ruling.
- No security headers from the API; TLS, CSP and framing rules depend on the reverse proxy.
- E-mail ownership is never verified; staff type the address at enrolment.
- A password change ends only the calling session in the HTTP route.

## 8. Existing frontend functionality

Reusable (logic): the API client's retry and error handling, the realm-aware 401 handling for report reads, stage and
report-status derivation, version-chain walking, formatting, and their tests.

To replace: the combined router and layouts, the login form that asks for an organisation id, every `pages/hospital`
file, staff services, permissions, and staff documentation. Styling is rebuilt around the official logo
(`GEPER/geper/assets/logo.png`).

## 9. Proposed architecture

A patient-only SPA at `/app/` (the API owns `/portal/*`, so UI routes are `/app/portal/*`), same origin as the API.
`app/` (router, shell), `features/` (one folder per area), `services/` (one module per API area), `components/`,
`utils/` (pure view logic), `types/`. No patient identifier is ever sent by the client. No credential or patient data
in web storage.

Backend changes on a separate branch `patient-portal-backend`:

1. `POST /portal/login` takes `{email, password}`; `org_id` becomes optional.
2. Identity resolution: case-insensitive candidates, fixed bcrypt work, generic refusal; if one password opens
   accounts in several hospitals answer 409 with those hospitals' names and let the patient choose. Never pick
   silently, never merge.
3. `GET /portal/me/account`, `/portal/me/test-details`, `/portal/me/consents`: session-bound, read-only.
4. `no-store` on portal responses (security headers stay with the reverse proxy).
5. Case-insensitive duplicate refusal at enrolment.

No schema migration is needed: the authenticator and request roles already hold the required column grants.

## 10. Implementation plan

1. Audit (this document). 2. Backend changes with tests on a disposable PostgreSQL. 3. Frontend foundation and
authentication. 4. Dashboard, tests, reports, timeline. 5. Profile, privacy, settings. 6. Trends empty state and gap
documentation. 7. Unit, integration, security, browser and accessibility testing. 8. Acceptance report.
