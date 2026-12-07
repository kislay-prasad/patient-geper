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
| 9 | All major pages responsive | **Met** | 11 pages × 4 widths, no overflow, axe clean at every width, 200 % text OK at 390 px, screenshots |
| 10 | Browser tests pass against the real backend | **Met (Chromium only)** | 143/143 + QA 87/87 (dev) + QA 87/87 (production build); Firefox/WebKit not runnable here |
| 11 | No staff or hospital UI added or modified | **Met** | no file under `src/pages/hospital`, staff services or staff login changed (shared edits listed in ARCHITECTURE) |
| 12 | Remaining backend dependencies documented | **Met** | PATIENT_PORTAL_BACKEND_GAPS.md (13 items) |

## Caveats an acceptor should know
* Released-report rows in the dev database were SQL-seeded (see TESTING). The portal read path is the real backend.
* Not delivered, because the backend cannot support them: report download, measurement trends, consent management, notifications, contact details, test names, priority.
* Unverified: screen-reader behaviour, non-Chromium browsers, contrast with tooling.
* The hospital browser suite showed an intermittent backend 500 (gap #13) during this work; it is not a portal defect and was not fixed (backend is out of scope).
* Nothing was pushed to the backend repository.

---
# Final QA acceptance (production-readiness review)
| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | All existing patient functionality works | **Met** | unit 39/39, integration 76 + 10 skipped, portal browser 143/143 |
| 2 | Patient data isolated and protected | **Met** | live isolation, cross-patient/org, staff↔patient refusal, hostile-input and no-enumeration tests |
| 3 | No critical/high security issue unresolved | **Met — with one medium open** | none critical/high found; medium: no `Cache-Control: no-store`/security headers on patient data (gap #14) → **must be added at the reverse proxy before go-live** |
| 4 | Pages work across screen sizes | **Met** | 4 widths × 11 pages (no overflow; axe; screenshots); nav and timeline defects fixed |
| 5 | Accessibility issues documented, critical addressed | **Met (automated + keyboard)** | axe: 1 serious + 3 moderate found → all fixed, 0 remaining; **no screen-reader testing** (limitation stated) |
| 6 | Browser compatibility tested where tooling permits | **Partly** | Chromium only; Firefox/WebKit blocked by network policy |
| 7 | Production configuration verified | **Partly** | build verified (`verify:dist`), no dev URL/credential in bundle, same-origin design, requirements listed; a **real production proxy/HTTPS deployment was not tested** (none available, none authorised) |
| 8 | Tests pass or failures explained | **Met** | all green on fresh runs; the known staff-side intermittent backend 500 (gap #13) did not recur but is unfixed |
| 9 | No hospital/clinical staff UI changed | **Met** | no file under `src/pages/hospital/`, staff services or staff pages changed; shared-file edits limited to the patient parts of `layouts.tsx`, `Login.tsx` (`PortalLogin` only) and `main.tsx` CSS import order (hospital screens re-checked 38/38) |
| 10 | Backend limitations accurately documented | **Met** | BACKEND_GAPS 1–15 (two new items from this review) |

**Go-live blockers:** gap #14 headers at the proxy; a staging run over real HTTPS through the real proxy; cross-browser (Firefox/WebKit) and screen-reader passes by someone with those tools.
