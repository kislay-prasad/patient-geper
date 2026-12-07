# Backend API mapping

Source of truth: the backend repository `kislay-prasad/GEPER` (read-only for this project) and, for what is
actually served, the running backend's `GET /openapi.json`. "Verified" means exercised against a **real running
backend** by `tests/integration` (Node, no mocks) or `tests/e2e/browser.mjs` (Chromium → UI → real API).

Router prefixes mounted by the backend: `/auth /portal /clinic /admin /lab /review /exceptions /healthz /readyz`.
The dev proxy and any production reverse proxy must forward **all** of them (a missing prefix is answered by the
proxy, not the API — this was a real bug found by the browser suite: `/lab` was not proxied).

Notation: ✔ verified live · ◐ exercised by the UI, shape taken from backend source · ✖ not available (see BACKEND_GAPS.md).

## Staff authentication (cookie `clinical_session`, Secure · HttpOnly · SameSite=Strict · Path=/)
| Endpoint | Used by | Status |
|---|---|---|
| `POST /auth/login` `{email,password,totp_code?}` → 204 + cookie | Login | ✔ 204; wrong password / missing TOTP / unknown user → identical 401 `Authentication failed.`; 5 failures lock the account (generic 401, no signal) |
| `POST /auth/logout` | sign out | ✔ (server-side invalidation; protected page redirects to login) |
| `GET /auth/me` → `{user_id, org_id}` | session probe | ✔ **no roles** |
| `GET /auth/me/access` → roles, capabilities, account state | capability-aware UI | ✖ **404 on the stock backend**; served by the patch in `docs/backend-patches/` (13 tests). UI falls back to "all areas shown; server enforces" |
| `POST /auth/password` | My account | ◐ (403 `password_change_required` handled) |
| `POST /auth/activate/{inspect,begin,complete}`, `/auth/password-reset/complete` | Activate | ◐ |

## Patient authentication (cookie `clinical_patient_session`, Path=/portal)
| `POST /portal/login` `{org_id,email,password}` | Portal login | ✔ 204; wrong password / wrong org / a staff e-mail → identical 401 |
| `POST /portal/logout` | sign out | ✔ session dead afterwards (401) |
| `GET /portal/me` → `{patient_id,name,dob,sex}` | profile/dashboard | ✔ own record only; a `patient_id` query is ignored |
| `GET /portal/me/tests` | tests, stage tracker | ✔ stages: order, sample, qc, analysis, review, report (derived server-side) |
| `GET /portal/me/reports`, `GET /portal/me/reports/{id}`, `GET /portal/me/trends` | reports/timeline | ✔ list; detail: **an unknown or not-yours id returns 401 even with a valid session** (handled — see below) |
| `POST /portal/password` | Settings | ✔ wrong current password rejected, session kept |

Cross-realm: a patient cookie is refused by every staff route and a staff cookie by every portal route, as cookie
**and** as bearer, with the same body as an anonymous call ✔.

## Clinical (staff)
| `GET /clinic/patients` (+filters, paging `{items,total,limit,offset}`) | Patients, dashboard totals | ✔ tenant scoped |
| `POST /clinic/patients` `{name,dob,sex}` | Register | ✔ sex codes are **`M/F/O/U`** (not words) → 400 otherwise |
| `GET /clinic/patients/{id}` | Profile | ✔ cross-org id gives the same refusal as an unknown id |
| `GET/POST /clinic/patients/{id}/consents`, `POST /clinic/consents/{id}/withdrawal` | Consent | ✔ history shape `{consent_id,patient_id,scope,status,recorded_at,withdrawn_at,superseded_by}` |
| `GET /clinic/tests`, `GET/POST /clinic/orders`, `…/{id}/placement`, `…/{id}/cancellation` | Orders | ✔ list org-scoped; cross-org cancellation refused |
| `GET /clinic/patients/{id}/genome/chromosomes[/{name}]` | Genomics tab | ◐ coordinates/alleles only |

## Laboratory
| `GET /lab/samples` (`qc_status`, `order_id`, paging) | Lab, dashboard QC counts | ✔ filter totals are exact server-side figures |
| `POST /lab/orders/{id}/samples` (accession), `POST /lab/samples/{id}/qc` | Lab | ◐; QC value other than `passed`/`failed` → 400 ✔ |
| `GET /lab/samples/{id}` | Sample | ◐ |

## Administration
| `GET /admin/users`, `…/{id}` , `POST …/roles`, `DELETE …/roles/{role}`, `…/disabled`, `…/unlock`, `…/password-reset-invitation` | Staff | ✔ list org-scoped (no org-B users); mutations ◐ |
| `GET/POST /admin/invitations`, `…/resend`, `…/revocation` | Invitations | ◐ |
| `GET /admin/organisation`, `GET/PUT …/retention-policy` | Organisation | ◐ |
| `GET /admin/activity`, `GET /admin/audit` | Activity / Audit | ✔ activity (Administrator); audit is Auditor-only |
| `POST /admin/patients/{id}/logins`, `…/patient-logins/{id}/{disabled,password,unlock}` | Account tab | ◐ |
| `GET /admin/patients/{id}/login` → portal-login status | Account tab | ✖ **404 on stock**; served by the patch |

## Review / reports
`GET /review/reports/{id}` (status), `…/signoff-state`, approval, release, final artefact, retraction: ◐ (`src/services/review.ts`).
There is **no list/queue endpoint** — reports are opened by ID. Approval needs a `document_sha256` produced by the
signer's tooling; release and final reports need the S3 artefact store (not configured in the dev backend).

## Handled backend behaviours worth knowing
* `/portal/me/reports/{unknown}` → **401 on a valid session**. `portal.report()` re-checks `/portal/me`; only if that
  also fails is the patient signed out; otherwise the UI shows "This report is not available." (unit-tested both ways).
* Writes are refused (403 `forbidden_origin`) unless Origin's host equals Host or is in `CLINICAL_ALLOWED_ORIGINS`;
  `Origin: null` and `Sec-Fetch-Site: cross-site` are refused ✔.
