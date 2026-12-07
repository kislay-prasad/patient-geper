# Patient portal — backend gaps

Each row: what is missing, the evidence, what the portal does instead, and the minimum the backend would need. The portal never
calls a staff endpoint to fill a gap and never fabricates data.

| # | Missing capability | Evidence (live, patient session) | Portal behaviour | Backend requirement |
|---|---|---|---|---|
| 1 | **Report document view / download** | `GET /portal/me/reports/{id}/{download,document,file,pdf}` → 404; `reports` has no content column; release needs the S3 store | "Not available in the portal yet" state on report detail; no button, no file | patient-authorised, own-report-only streaming endpoint (or short-lived signed URL) that never exposes bucket/keys; audited; withdrawn reports excluded |
| 2 | **Clinical measurements / results / reference ranges** | `/portal/me/trends` returns only report nodes + amendment edges | History page plots **dates only** and says so; "Measurements over time: not available" | `GET /portal/me/measurements` with value, unit, taken-at, reference range, source report id; patient-authorised and retraction-aware |
| 3 | **Consent history and withdrawal** | `GET /portal/me/consents`, `/consent` → 404; staff consent routes are role-gated (must not be called) | Privacy page: not available, contact the hospital | read-own consent history; withdrawal request with audit trail and confirmation semantics decided by the founder |
| 4 | **Notifications** | `GET /portal/me/notifications` → 404 | no feed, no unread count; derived **record alerts** (failed QC, withdrawn/retracted/superseded report) are shown and labelled as such | notification read model (events: status change, report released, account notice) + mark-read |
| 5 | **Contact details** | `/portal/me` has four fields only; `/portal/me/contact`, `/profile` → 404 | "Not shown" card | read-own contact (and a policy for who may change it) |
| 6 | **Test name / priority** | absent from `/portal/me/tests` | "Test name not shown"; priority omitted | add `test_name` (patient-safe label); priority only if the founder deems it patient-visible |
| 7 | **Single-test detail** | `/portal/me/tests/{id}` → 404 | detail page filters the real list client-side; unknown id → not-found state, no request made with it | optional; list is sufficient while small |
| 8 | **Stage timestamps** | only `created_at/placed_at/cancelled_at` | no per-stage dates are shown or invented | optional `stage_at` per stage |
| 9 | **Withdrawn report ↔ test link** | withdrawn item has no `order_id` (by design) | withdrawn notice listed separately; its test shows "in progress" per the backend's stages | decide whether a withdrawn report's test should say so |
| 10 | **Unknown/foreign report id returns 401** on a valid session | verified | client re-checks the session; shows "could not be found"; no sign-out | 404 for not-found, keep it identical for foreign ids |
| 11 | **Silent live-session cap per login** | Postgres log: `mint_patient_session: too many live sessions for this login`; client sees generic 401 | login hint mentions it; Settings explains | safe distinct code (or evict oldest) |
| 12 | **Lockout is indistinguishable from a wrong password** | generic 401 by design | message says repeated failures lock the account | keep (anti-enumeration); optionally a generic "try again later" code |
| 13 | *(staff-side, observed)* `SessionExpired` surfaces as **500** on some staff routes under parallel requests (`bind_tenant: no live session`) | seen 3× in hospital browser runs, intermittent; cause not established | out of scope; portal handles any 5xx with a retry banner | map `SessionExpired` to 401 on every route |
