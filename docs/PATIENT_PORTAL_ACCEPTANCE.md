# Patient portal — acceptance

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | Patient can securely log in and out | **Met** | real form login; cookie flags; server-side logout verified; expiry flow |
| 2 | Dashboard shows genuine patient data | **Met** | counts equal real API data (5/2/1/2); alerts derived from real flags; nothing estimated |
| 3 | Patient can view available tests | **Met** | list, filters, detail |
| 4 | Test progress reflects backend states | **Met** | six backend stages only; failed QC / cancelled never styled as success; verified on real seeded orders |
| 5 | Released report metadata and details viewable | **Met (metadata only)** | list, detail, amended/superseded history, retracted/withdrawn (410) notices |
| 6 | Downloads only if authorised backend support exists | **Met (none exists)** | explicit unavailable state; no file, no S3 path; gap #1 |
| 7 | Clinical graphs use genuine authorised data | **Met in the only honest way** | a real-date timeline of tests/reports; **no measurement chart** because the backend sends no measurements (gap #2); labelled "not a graph of results" |
| 8 | Missing consent/notification functionality documented honestly | **Met** | Privacy page + gaps #3, #4 with 404 evidence |
| 9 | All major pages responsive | **Met** | 11 pages × 4 widths, no overflow, screenshots |
| 10 | Browser tests pass against the real backend | **Met** | 143/143 |
| 11 | No staff or hospital UI added or modified | **Met** | no file under `src/pages/hospital`, staff services or staff login changed (shared edits listed in ARCHITECTURE) |
| 12 | Remaining backend dependencies documented | **Met** | PATIENT_PORTAL_BACKEND_GAPS.md (13 items) |

## Caveats an acceptor should know
* Released-report rows in the dev database were SQL-seeded (see TESTING). The portal read path is the real backend.
* Not delivered, because the backend cannot support them: report download, measurement trends, consent management, notifications, contact details, test names, priority.
* Unverified: screen-reader behaviour, non-Chromium browsers, contrast with tooling.
* The hospital browser suite showed an intermittent backend 500 (gap #13) during this work; it is not a portal defect and was not fixed (backend is out of scope).
* Nothing was pushed to the backend repository.
