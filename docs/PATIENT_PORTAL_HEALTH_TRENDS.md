# Health Trends: what exists, what is missing, what it would take

**Finding: there are no health measurements to chart.** The portal receives none, and the clinical database has no place
to hold them. The page is therefore an explained empty state that calls no API.

**Update (2026-12):** the page is no longer an empty state. "Health Insights" now shows an OVERVIEW OF THE PATIENT'S OWN RECORDS: counts of tests by status, reports released, replaced, retracted or withdrawn, and where each test stands (`src/utils/overview.ts`, built only from `/portal/me/tests`, `/reports` and `/trends`). It still charts, scores and interprets nothing, because the finding below still holds: there are no health measurements.

## What was inspected

- Portal: `src/features/health-trends/Trends.tsx`, the patient services and types
- Backend: `clinical/portal_endpoints.py`, `DataAccess.list_my_report_trend`
- Database: `clinical/schema.sql` and migrations 0001 to 0027
- Pipeline and export code, searched for measurement, observation, LOINC, FHIR, HL7, biomarker and risk-score terms

This was a reading of code and schema. No patient database was queried.

## What data exists

| Data | Where | Can it be a health trend? |
|---|---|---|
| Released reports in order, and which one amends which | `GET /portal/me/trends` | No. Document history |
| Test orders, sample and processing dates, report release dates | `/portal/me/tests`, `/portal/me/reports` | No. Process events, already on the Timeline |
| Name, date of birth, sex | `/portal/me` | No |
| Sequencing quality figures, such as mean depth and share of bases read at 20x | pipeline output | No. They describe the laboratory run, not the patient |
| Variant read fractions, mitochondrial heteroplasmy, population frequencies, prediction scores | pipeline output in `interpretations.run_document`, `call_sets.parsed_document` | No. Genetic findings and predictions; also unreviewed output that the portal must not expose |

`/portal/me/trends` returns `report_id`, `order_id`, `released_at`, `amends_report_id`, `superseded_by_report_id` and
`is_retracted`. It is scoped to the signed-in patient and carries no value, unit or measurement name. Withdrawn reports
are left out.

## What is missing

- A source of repeated clinical measurements. No inbound feed of laboratory results or observations was found; the
  LIMS code exports
- Storage for a value with its unit, date, method, reference range and the record it came from
- Review and release rules for individual values
- A patient route that returns them

## Categories that could be supported

**None from the current data model.** Which categories could come later depends on a source that does not exist yet and
on a clinical decision about what patients may see. Nothing in the repository settles either, so none are listed.
Genetic results, variants and risk predictions are not candidates.

## Backend work needed (not started)

1. Decide, with clinical sign-off: the source system, which measurements may be shown, and their wording
2. A reversible migration for a measurements table: organisation, patient, source order or report, code, name, value,
   unit, observed date, method, reference range, provenance, release and withdrawal state
3. The same tenant isolation, patient ownership checks and least-privilege grants as other patient records
4. A reviewed ingestion path. Unverified or synthetic data must stay marked and unreleased
5. `GET /portal/me/measurements`, with no patient identifier in the request, released values only, audited and not
   cached: `[{code, name, unit, method, points: [{observed_at, value, reference_low, reference_high, report_id}]}]`
6. Tests that one patient and one organisation cannot read another's values

## Frontend work needed once that route exists

- A measurements service and types
- Loading, error, empty and data states on this page
- A choice of measurement, then a line chart with a table of the same values for screen readers and small screens
- Units, dates and source report beside every value; reference ranges only as supplied
- No line joining values with different units or methods; one value is shown as a value, not a trend
- No "better" or "worse" wording or colouring unless clinically approved

## Possible without changing the clinical data model

Only presentation: the current empty state and its links to the Timeline and reports. Report history could be listed on
this page, but it would repeat the Timeline and invite reading documents as health measurements, so it is not.
