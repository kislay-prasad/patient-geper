# Plan: bring the patient-portal backend onto GEPER `master`

Status: written 2026-12-12. Done and merged into GEPER `master`: steps 1 to 4 (pull request 105), the hospital
directory as 0044 and report provenance as 0045 (pull request 109). Patient-facing reports (0026) will NOT be
ported: decided 2026-12-12 to use master's sealed plain-language summary (option B1, migration 0040) instead. See
`BACKEND_VERSION.md`.

## Why a port, not a merge

`kislay-prasad/GEPER` branch `patient-portal-backend` (3 commits) and `master` do not share history. The branch started from
a snapshot (commit `3eefa23`) that has patient-portal backend work `master` does not have, and `master` has moved on with
other patient-portal work the snapshot does not have. A normal merge gives conflicts in about 30 places in 17 files, and the
migration numbers 0029 and 0030 mean different things on each side.

## What only the portal branch has (must be brought across)

Endpoints (`clinical/portal_endpoints.py`): `/portal/me/account`, `/portal/me/test-details`, `/portal/me/consents`,
`/portal/me/reports/{id}/document` (report download).

Sign-in (`clinical/auth_endpoints.py`, `clinical/data_access.py`): e-mail-only patient sign-in `patient_login_resolving`
(`org_id` optional; 409 `organisation_choice_required` names the organisations so the person picks one), plus
`patient_login_verified_email` for Google sign-in.

New modules: `sign_in_code.py` (e-mailed code, trusted device), `federated_login.py` (Google and Microsoft),
`sms_gateway.py` and `phone_verify.py` (text-message code, off until configured), `directory_app.py` and
`directory_endpoints.py` (public hospital directory), `patient_report.py` (patient-facing report templates, approval,
provenance), `data_provenance.py`, `deployment_environment.py`.

Migrations on the branch (numbers must change on `master`, which already has 0029 to 0040):

| Branch | What | New number on master |
|---|---|---|
| 0026_patient_facing_reports | patient-facing report templates and approval | 0041 |
| 0027_patient_report_provenance | report provenance | 0042 |
| 0028_hospital_directory | public hospital directory | 0043 |
| 0029_order_cancellation_reason | why a test was cancelled | 0044 |
| 0030_patient_login_phone | mobile number for sign-in codes | 0045 |

Each one needs its rollback renumbered too, and the table of migration hashes at the end of `clinical/schema.sql`
(`master` already lists 0029 to 0040 there).

Tests that only the branch has: `test_hospital_directory.py`, `test_patient_report_provenance.py`,
`test_portal_email_login.py`, `test_portal_report_download.py`, `test_portal_sign_in_code.py`, `test_portal_text_code.py`,
`test_portal_federated_login.py`.

## What only `master` has (must be kept as it is)

Migrations 0029 to 0040 (guardian consent, data-principal requests, breach reporting, shared rate limits, audit-log
context, QC failure is final, duplicate decisions, organisation time zone, idempotent writes, order cancellation requests,
patient report summaries). Patient endpoints `/portal/me/data-summary`, `/me/requests`, `/me/request-timelines`,
`/me/tests/{order_id}/cancellation-requests`, `/me/reports/{id}/summary`. `shared_throttle`, the patient-route census tests
and the route-count pins.

## The decision that is not mine to make

Two designs for the patient-readable report exist. `master` has "option B1": sealed, fixed sentences, off by default
(`/summary`, migration 0040). The branch has template-based patient reports with approval and provenance
(`patient_report.py`, `/document`). They overlap. Someone who owns GEPER's clinical rules must say: keep both, keep only
`master`'s, or replace. Until then, step 5 below is blocked.

## Steps (each on a fresh branch cut from the current `master`; never push to `master`)

1. Branch `patient-portal-port` from `master`. Add only the new modules and tests (no existing file changed). Run the
   branch's own tests that need no database.
2. Add the five migrations with new numbers, their rollbacks, and the hash rows in `schema.sql`. Run the migration and
   rollback tests (`test_verify_data11_migrations_and_rollback.py`, `test_onb_db_migration.py`) on a throwaway PostgreSQL.
3. Add the new DataAccess methods (`patient_login_resolving`, `patient_login_verified_email`, `get_my_account`,
   `list_my_test_details`, `list_my_consents`, `get_my_report_document`, phone and cancellation-reason methods) next to
   `master`'s patient methods. Update the classification and transaction-guard tests
   (`bound_roles_classification.py`, `test_dbp31_transaction_guard.py`, `test_w132_login_refusal_parity.py`).
4. Add the endpoints and the sign-in changes (`auth_endpoints.py`, `credential_endpoints.py`, `portal_endpoints.py`). Keep
   the rule that every patient refusal looks the same. Update the route-census pins that `master` already added.
5. Report-design decision above, then bring `patient_report.py` or drop it.
6. Run the whole suite in the cloud on a throwaway database (about 3.5 hours). Compare any failure with the same test on `master`.
7. Open a pull request into `master`. A person who knows GEPER reviews it, above all the sign-in code and the migrations.
   Nobody merges it until that review and the full suite are done.

## Safety rules for this port

- Never touch GEPER production containers or data; use a throwaway database with made-up data.
- No secrets in the branch; Google, Microsoft, e-mail and SMS settings come from the server's private settings.
- The directory service and booking service stay separate programs; this plan does not change them.
- The portal repo (`patient-geper`, branch `soma-assistant-step1`) is not changed by this port, except its note
  `docs/BACKEND_VERSION.md`, which then names the new backend branch.
