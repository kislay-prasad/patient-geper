# Backend gaps (requirements, not fabricated features)

The UI never invents these. Each row says what the UI does instead and what the backend would need.

| # | Gap | Effect / UI behaviour | Requirement |
|---|---|---|---|
| 1 | `/auth/me` returns no roles | Cannot show role-accurate navigation | `GET /auth/me/access` — **patch provided** (`docs/backend-patches/`), tested (13 tests + census guards) |
| 2 | No patient portal-login read | Account tab cannot show "has login / disabled / locked" | `GET /admin/patients/{id}/login` — **patch provided** (no secrets, Administrator only) |
| 3 | No staff report list / approval queue | Reports opened by ID only | `GET /review/reports?state=` (org-scoped, Interpreter/Approver/Auditor) |
| 4 | No interpretation / evidence routes | Genomic workspace is coordinates only; no evidence, no ACMG classification UI | Interpretation + evidence CRUD/read with role gates |
| 5 | No sample rejection record | Rejection handling cannot be recorded | `POST /lab/samples/{id}/rejection` with reason |
| 6 | No QC history (re-record overwrites) | UI warns that a verdict is overwritten | append-only QC events |
| 7 | No dashboard aggregates | Only real `total`s and exact filter totals shown (patients, orders, samples, QC passed/failed/pending) | `GET /admin/dashboard` (queue ages, approvals pending, releases) |
| 8 | No departments / hierarchy | Not shown | Out of scope until modelled |
| 9 | No portal consent / measurement / variant / notification APIs | Patient portal shows none; **no charts** | Patient-authorised read APIs; until then no graphs |
| 10 | Portal tests carry no test name | Shown by order/dates and stage only | add `test_name` to `/portal/me/tests` |
| 11 | `/portal/me/reports/{unknown}` → 401 on a valid session | Handled client-side (not treated as logout) | should be 404 |
| 12 | Account lockout is silent (generic 401) | Login page can only say "check your credentials… repeated failures lock" | acceptable by design (anti-enumeration); admin can unlock |
| 13 | Approval needs `document_sha256` from signer tooling | Approve form asks for it; the UI cannot compute a signature | signer integration |
| 14 | Release / final report need the S3 artefact store | Not exercisable on the dev backend | deployment dependency |
| 15 | Staff password reset | Uses the reset-invitation flow (no direct set) | none |
| 16 | **Live-session cap per patient login, refusal hidden behind the generic 401** (`mint_patient_session: too many live sessions for this login`, visible only in the database log) | A real patient who has hit the cap is told "check your credentials" and cannot sign in until older sessions expire. The UI cannot tell this from a wrong password | return 429/409 with a safe code, or evict the oldest session; keep the anti-enumeration property for *unknown* accounts only |
| 17 | The backend's own test-suite resets cluster-wide `clinical_*` role passwords and tries to drop roles | Running it against the same PostgreSQL cluster as a live dev backend **took the dev API down** (`database_unreachable`) — it happened in this project; recovered by restoring role passwords | run it only on a dedicated, disposable cluster (container); documented in TESTING_AND_ACCEPTANCE.md |
| 18 | CORS / same-origin | SPA must be same-origin with the API (or listed in `CLINICAL_ALLOWED_ORIGINS`) | documented in README |

Backend patch hygiene: delivered as a patch file, **not pushed** to `kislay-prasad/GEPER`.
