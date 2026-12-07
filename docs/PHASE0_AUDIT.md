# Phase 0 — Codebase audit

Frontend: this repo, branch `claude/epic-wright-i6c7k4`. Backend: `kislay-prasad/GEPER` @ `29eac0c`
(read-only clone; nothing is pushed there). All backend statements below were read from source
(`clinical/*.py`, `schema.sql`) — items marked **[verify]** are re-checked against the running
backend in Phase 1 and the result recorded in `TESTING_AND_ACCEPTANCE.md`.

## 1. Existing frontend (Phase 1 deliverable)

Vite + React 18 + TS + React Router; one SPA under `/app`. ~2.4k lines, 3 test files / 20 tests.

| Area | Files | State |
|---|---|---|
| API layer | `services/api-client.ts`, `staff.ts`, `portal.ts` | single fetch wrapper, realm-scoped 401 events, GET-only retry |
| Sessions | `services/auth-context.tsx`, `sessions.tsx` | two providers, mounted per route area |
| Staff UI | `pages/hospital/*` | dashboard (2 real totals), patients list/register/detail (overview, orders, consent, account access), password |
| Patient UI | `pages/portal/Portal.tsx` | dashboard, profile, tests+tracker, reports (+410 notice), timeline, settings |
| Shared | `components/ui.tsx`, `hooks.ts`, `StageTracker.tsx`, `layouts.tsx`, `styles.css` | small component set; one CSS file |
| Config | `vite.config.ts` | proxy of `/auth /clinic /admin /portal`, `base=/app/` |

Never run against the real backend. Browser checks so far used network-level mocks only.

## 2. Existing backend (what actually exists)

Mounted routers (`clinical/app.py`): `/auth/*`, `/portal/*`, `/clinic/*`, `/admin/*`, `/lab/*`,
`/review/*`, `/exceptions/*`, `/clinic/patients/{id}/genome/*` (+ `/portal/me/genome/*` behind
`CLINICAL_ENABLE_PATIENT_GENOME`). A second app (`platform_app.py`, `/platform/*`) is a separate
operator plane and is out of scope for the hospital UI.

Roles (`schema.sql` CHECK): `Orderer, Lab technician, Interpreter, Approver, Administrator, Auditor, System`
(`System` is machine-only). `Legal and Privacy` appears in `/review/legal-holds` gating in docs but is
**not** in the schema CHECK list **[verify]**.

Key role sets (`data_access.py`): patient read = Orderer/Interpreter/Approver; order read = all
clinical roles + Auditor (clinical fields hidden from Lab/Auditor); consent read = Orderer/Interpreter/
Approver/Auditor; sample read = Lab/Orderer/Interpreter/Approver/Auditor; report read =
Interpreter/Approver/Auditor/Administrator. Everything else is gated inside individual DAO methods.

## 3. API compatibility (frontend ↔ backend)

Phase 1 calls match the source models field-for-field (types were copied from the pydantic models).
Known mismatches / unverified: cookie `Secure` over plain-HTTP dev **[verify]**; `Origin`≈`Host` through
the Vite proxy **[verify]**; `__Host-` cookie prefix mentioned in `origin_guard.py` (source sets plain
names) **[verify]**.

## 4. Missing endpoints (blocking UI the task asks for)

| Needed by | Missing | Evidence |
|---|---|---|
| Role-aware nav | Roles/permissions on `/auth/me` (returns `user_id`,`org_id` only). Only `GET /admin/users/{id}` (Administrator) returns roles | `endpoints.py:575` |
| Patient account admin | Read of a patient's login (exists? status, disabled, locked, timestamps) | no GET on `patient_logins`; `schema.sql` has the columns |
| Approval queue / report list | **No list of reports.** Only by `report_id`. No way for staff to discover ids | `review_endpoints.py` route list |
| Interpretation queue | **No HTTP route lists or reads interpretations.** Not in any router | route census |
| Evidence workspace (ClinVar/gnomAD/ACMG/gene/transcript/consequence) | None. Clinician genome map returns coordinates + alleles + variant_type only, by design | `genome_analysis/summary.py` header |
| Dashboard metrics (QC counts, queues, releases) | No aggregate API. Derivable: patient/order totals, sample counts via `/lab/samples?qc_status=` | |
| Lab: sample rejection, QC history | No rejection route; QC can be re-recorded and **overwrites** the previous verdict | `record_qc` UPDATE |
| Order→report link for staff | Staff order summary has no report id | `OrderSummary` |
| Patient: consent, report content, measurements, variant history, notifications | None | `portal_endpoints.py` header |
| Departments / hospital hierarchy | No table or API | `schema.sql` |
| Test names on portal | `PortalOrderItem` has no test name | |

## 5. Existing but not yet used by the UI

`/admin/users*` (list, profile, roles grant/revoke with step-up TOTP, disable, TOTP enrol),
`/admin/invitations*`, `/admin/staff` (directory), `/admin/activity`, `/admin/audit`,
`/admin/organisation` (+PATCH, retention policy GET/PUT), `/admin/tests`, `/admin/reports/{id}/retraction`,
`/users/{id}/password|unlock`, MFA enrol-code/recovery, `/lab/*` (accession, QC, samples),
`/review/*` (status, revision, signoff-state, review-history, concurrence/disagreement, submission,
approval, return, release, final-report record/artefacts, retraction reviews/notifications,
legal holds), `/clinic/orders` POST/placement/cancellation, `/clinic/patients/{id}/genome/*`, `/exceptions/*`.

## 6. Security issues

Frontend: (F1) no role-aware gating — pages rely on 403 (backend still authoritative);
(F2) org id in `localStorage` for portal login (non-secret, accepted); (F3) no CSP / security headers
(deployment concern, documented); (F4) no idle-session UX beyond 401 handling; (F5) dev server
proxy only — no production serve config.
Backend (reported, not changed): (B1) QC verdict is overwritable with no history — a `failed` can
be replaced by `passed`; audited but not state-guarded; (B2) in-process login throttle only
(documented in source); (B3) patient accounts have no MFA (documented); (B4) `GET /exceptions/worklist`
takes `owner` as a caller-supplied parameter (confirm scoping **[verify]**); (B5) plaintext-HTTP
deployment is not production-ready per `CLINICAL_DEPLOYMENT.md`.

## 7. Technical debt

Single CSS file; no table/form component library; pages mix fetching and layout; test coverage
is utils/api only (no page tests); no E2E; README lacks deployment steps.

## 8. Implementation order

1. Run the real backend; verify Phase 1 end-to-end (blocks everything else).
2. Roles: backend patch for `/auth/me` roles + patient-login read (cannot be pushed to backend;
   delivered as a reviewed patch + tested on a local patched copy); frontend feature-detects.
3. Permission layer + role-aware shell.
4. Admin: staff, invitations, roles (step-up), organisation, retention, activity/audit.
5. Lab workspace (samples, accession, QC) — real routes only.
6. Clinical genome view + report governance workspace *by report id* (no list API).
7. Patient portal polish; documented gaps for graphs/consent/notifications.
8. Component library consolidation, responsive pass, test matrix, docs.
