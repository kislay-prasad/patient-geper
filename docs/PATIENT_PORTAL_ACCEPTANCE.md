# Acceptance

State on 2026-12-08. All testing was local, with synthetic data. **Nothing has been deployed, and the portal is not
claimed to be production-ready or compliant with any regulation.**

Words used below: **Tested** = implemented and covered by a test that was run; **Partial** = works with a stated limit;
**Blocked** = needs backend capability or a human decision; **Not implemented** = absent.

## Features

| Feature | State | Notes |
|---|---|---|
| Patient-only application, no staff routes, links or components | Tested | unit guard, browser test |
| E-mail and password sign-in, hospital choice for a shared address | Tested | an address at more than three hospitals needs staff help |
| Forced password replacement, password change, sign-out, session expiry | Tested | a password change ends only the session that made it |
| Dashboard | Tested | notices are derived from the patient's own records |
| Test list with search, filter, sort; six-stage test detail | Tested | detail is taken from the list; there is no single-test route |
| Released reports, amendment history, withdrawal notices | Tested | status and metadata only; a withdrawn report is not linked to its test |
| Report PDF download | Tested | the approved **patient report** only; never the clinical PDF. Wording not clinically approved |
| Patient report: letterhead, logo, A4 layout, five classifications and negative | Tested | pages inspected by eye for three synthetic cases and one real download |
| Patient report blocked when a condition or verified laboratory address is missing | Tested | |
| Staff screen for wording and per-report approval | Not implemented | API only |
| Findings or summary on screen | Blocked | no patient-safe content exists |
| Timeline | Tested | recorded events only |
| Health trends | Blocked | no measurements exist; an explained empty state says so ([investigation](PATIENT_PORTAL_HEALTH_TRENDS.md)). With this change: unit 68, browser 48, integration 28 passed and 1 skipped |
| Profile | Partial | read-only |
| Privacy and consents | Partial | read-only; no withdrawal |
| Settings | Partial | password change only; no preferences or session list |
| Forgotten password, notifications, second factor | Not implemented | see [backend gaps](PATIENT_PORTAL_BACKEND_GAPS.md) |
| Loading, empty and error states | Tested | |
| WCAG 2.2 AA | Partial | automated checks pass; no manual or screen-reader testing, so conformance is not claimed |
| Phone and tablet layouts | Partial | emulated sizes in Chrome; no real devices |

## Frontend results

See [testing](PATIENT_PORTAL_TESTING.md) for commands. Re-run against the final backend code:

- Type check and production build pass
- Unit and component: 68 passed
- Integration and security: 28 passed, 1 skipped; the skipped rate-limit test passed separately
- Browser (desktop, tablet, Pixel 7 emulation, and a 320px width): 45 passed, including a real PDF download; axe found no
  violations on the screens checked
- No linter is configured for the portal, so no lint result exists
- `npm audit`: 0 known vulnerabilities

One browser test had a timing race (it could read the page being left) that made it fail on two of three sizes in a run
on a busy machine. The test was corrected; the application was not changed.

## Interface refinement

- Redesigned layout, navigation, dashboard, progress tracker, lists, timeline and sign-in. No API call, authentication,
  ownership rule or PDF code changed
- A page that fails to load now says so and offers a reload instead of leaving the screen blank
- The sign-in box writes "MY GE FILE" in pencil above the form (ported from GEPER Ad Studio), in a loop; clicking the
  words pauses it, and with reduced motion it is shown complete and still. The box has no logo or visible title; the
  "Patient Portal" heading remains for screen readers. Rerun after this change: typecheck and build pass, unit 68,
  browser 45, integration 28 passed and 1 skipped
- Open: a test whose report was withdrawn still reads "In progress", because the backend does not say which test a
  withdrawn report belongs to. The timeline has no paging. There is no hospital logo or name on the sign-in page: the
  hospital is not known before sign-in

## Backend results

- Full clinical suite, four shards on disposable databases: **6938 passed, 13 failed, 2 skipped**. All 13 failures were
  tests that still described the database before migration 0027 (table, privilege and migration counts), plus the new
  table missing from the organisation-isolation list (`ORG_SCOPED_TABLES`). Fixed; every affected test file was then
  rerun and passes. **The whole suite was not repeated after those fixes.**

- `ruff check` and both `mypy` configurations (as Linux) pass
- Two database migrations with rollback scripts: `0026_patient_facing_reports` (two tables) and
  `0027_patient_report_provenance` (one table, one column). Covered by the suite's migration and rollback tests on
  disposable databases. Neither has been run on a hospital database

### Existing tests that were changed

The backend pins its routes and handler shapes with census tests. These were updated for this work and should be
reviewed with it:

| Test file | Change |
|---|---|
| `test_w132_structural_guards.py`, `test_w138_patient_portal_api.py`, `test_w157_laboratory_reachability.py`, `test_closure_data16_rpt19_withdrawn_reports.py` | four new patient routes declared (109 → 113); a new check that the three record routes carry no report; the check that no patient route serves a document now names the one that does |
| `test_w132_login_refusal_parity.py` | the patient handler now calls `patient_login_resolving`; added a check that it reads no staff credential |
| `test_verify_data11_http_surface.py` | `/portal/` answers may set `Cache-Control: no-store`, and no other security header |
| `test_idn08_handlers_run_off_the_event_loop.py`, `test_onb_http_structural.py` | new routers and handler count; the route wrapper is still the one coroutine |
| `test_dbp31_transaction_guard.py`, `bound_roles_classification.py` | the new login method declared, with its reason for writing before refusing |
| `test_w132_structural_guards.py`, `test_w157…`, `test_idn08…`, `test_w139…`, `test_w168…`, `test_portal_endpoints_http.py` | nine staff routes and the download route declared; a path may now serve two methods as two routes |
| `test_onb_db_migration.py`, `test_verify_data11_*`, `test_stab_data11_application_cutover.py`, `test_w147…`, `test_w135…` | migration 0026, its two tables and their privileges counted |
| `test_identity.py` (guard unchanged), `test_w147…`, `test_onb_db_migration.py`, `test_stab_data11…`, `test_verify_data11_*` | migration 0027 and `record_provenance` counted; the application roles may only read the new table |
| `test_e10_retraction_composition.py`, `test_closure_rpt13_retraction_propagation.py` | the new retraction readers and the two new methods that return stored bytes, each required to know about retraction |

## Needs human approval

1. Review and merge `patient-portal-backend`, including the changed tests above. In particular, the API now sets
   `no-store` on patient answers, an addition to the earlier decision that the proxy sets response headers (AUTH-11).
2. E-mail-only sign-in and the hospital choice it can reveal after a correct password.
3. Clinical review of the patient report: all wording, which findings are shown, and the rule that a pathogenic, likely
   pathogenic or uncertain finding without a recorded condition blocks release. Privacy and legal sign-off for the name and
   date of birth and for the electronic approval record. The laboratory's verified name and address
   ([details](PATIENT_PORTAL_BACKEND_GAPS.md#1-the-patient-report-built-not-approved-for-use)).
4. Removal of the staff application from the frontend branch (it remains in history at `8e399f1`).
5. Major dependency upgrades: React Router 7, Vite 7, Vitest 4.
6. Pushing either branch, and any deployment.

## Before production

The [staging checklist](PATIENT_PORTAL_DEPLOYMENT.md#staging-checklist-not-done) is entirely open, including penetration
testing, an accessibility audit, Safari, Firefox and real devices, load testing, and clinical and privacy sign-off.
