# Backend gaps

What the portal cannot do because the GEPER backend does not support it, or because a person has to decide first.
The portal shows an honest notice or empty state in each case. Nothing here is simulated.

The contracts under "Proposed" are **suggestions only**. No such endpoint exists and the portal calls none of them.

## Needs a human decision before it can be built

### 1. Report document (PDF) download
Signed final PDFs are stored (`report_final_artifacts`), but only staff routes serve them. They name the approver and
list variants, both of which the patient API deliberately withholds, and `GEPER_CLINICAL_PLATFORM_SPEC.md` §16
recommends no patient access in the first version. The portal says the document is not available online and shows the
hospital's contact details.

**Decide:** may patients download reports; which rendering (the signed clinical PDF or a patient version); any delay
after release; whether a clinician must have discussed it first.

**Proposed:** `GET /portal/me/reports/{report_id}/document`, off by default; session-bound ownership; released, not
retracted, not withdrawn; digest verified before sending; streamed by the API (never a storage link);
`Content-Disposition: attachment`, `Cache-Control: no-store`; every download audited.

### 2. Report content and findings
There is no patient-safe content field. The pipeline's run document is unreviewed output and must not be shown.
**Proposed:** a reviewed `patient_summary` written and signed off with the report.

## Not supported by the backend

| Capability | Today | What would be needed |
|---|---|---|
| Health trends | No longitudinal measurements exist. `/portal/me/trends` is report amendment history, not measurements. | `GET /portal/me/measurements` → `[{code, name, unit, points: [{observed_at, value, reference_low, reference_high, report_id}]}]`, from released reports only, with clinical sign-off of what may be charted |
| Profile editing | Staff only | A request-for-correction route that staff approve, rather than direct editing of clinical identity |
| Consent withdrawal | `withdrawn_by` records a staff user | A patient-initiated request with an agreed meaning (what stops, what is retained) and an actor model for patients |
| Forgotten password | Administrator reset only | Verified e-mail delivery and single-use, short-lived reset tokens |
| Notifications | No model | Notification records and delivery preferences. The dashboard notices are derived from the patient's own records |
| Session list, sign out everywhere | Not exposed | Patient routes over `patient_sessions` |
| One test by id | List only | `GET /portal/me/tests/{order_id}` |
| Pagination | All lists are complete | Cursor pagination, when volumes require it (the test list pages in the browser) |

## Behaviour a patient may notice

- **Twenty live sessions per patient.** `mint_patient_session` refuses a 21st session that has not been signed out or
  reached its 24-hour limit. The sign-in is refused with the generic message. From the SQL, sessions that have only
  idle-expired still count (not separately tested). Someone who signs in often and never signs out could be blocked
  for up to a day. Observed while testing. **Recommended:** ignore idle-expired sessions, or end the oldest.
- **A withdrawn report is not linked to its test.** The withdrawal item carries no `order_id`, and the test's report
  stage returns to "not started", so that test reads as "In progress".
- **A password change ends only the session that made it**, not the patient's other sessions.

## Security and operational gaps (existing before this rebuild)

- Sign-in and password-change throttles are in memory, per process.
- No second factor for patients.
- Reads of the patient record, tests, account and consents are not audited (report reads are). The three new routes
  follow the same open ruling.
- E-mail ownership is never verified.
- No index on `lower(btrim(email))` in `patient_logins`; add one by migration before large volumes.
- An address registered at more than three hospitals cannot sign in with e-mail alone; staff help is needed.
- Two logins in one hospital differing only in letter case, with the same password, are refused until staff correct them
  (new enrolments of this kind are now rejected; existing rows are untouched).
