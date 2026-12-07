# Patient portal
> **Superseded for portal work by** `PATIENT_PORTAL_AUDIT.md`, `PATIENT_PORTAL_ARCHITECTURE.md`, `PATIENT_PORTAL_API_MAPPING.md`, `PATIENT_PORTAL_BACKEND_GAPS.md`, `PATIENT_PORTAL_TESTING.md` and `PATIENT_PORTAL_ACCEPTANCE.md`.

Routes (under `/app/portal/*`): login, dashboard, profile, tests, reports (+detail), timeline, settings.
Own session cookie (`clinical_patient_session`, `Path=/portal`), own provider; **no route takes a patient id**.

* **Tests**: per order, the six derived stages — order, sample, QC, analysis, review, report — with `completed /
  in_progress / not_started / failed / cancelled` (QC failure and cancelled order are visually and textually distinct,
  never green). Stages come from the backend; the UI does not infer progress from the stored order state.
* **Reports**: only released reports are listed by the backend. Detail handles 410 (withdrawn notice) and the
  unknown-id 401 quirk. **No report download** (no patient-authorised artefact route exists).
* **Timeline**: from `/portal/me/trends` points (report dates); it is a list, **not a chart**.
* **Settings**: change password (`/portal/password`).
* Not provided, by design: charts/graphs, measurements, variants, consent management, notifications, demographic
  editing — no patient-authorised APIs exist (BACKEND_GAPS #9). Requirements are written there instead of mocks.

Verified live (real backend + real browser): Patient A sees only Asha Verma, Patient B only Meera Nair; neither sees
the other's order ids; a patient session is refused by all staff routes; logout kills the session; the staff patient
directory is not reachable with a patient session.
