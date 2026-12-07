# Architecture

A patient-only single-page application (React 18, TypeScript, Vite, React Router, plain CSS, inline SVG icons) served at
`/app/` from the **same origin** as the GEPER API, which owns `/portal/*`. It contains no staff, laboratory or
administration code.

```
Browser ── https ── reverse proxy ──┬── /app/*     static build (dist/)
                                    └── /portal/*  GEPER API ── PostgreSQL (row-level security)
```

## Source layout

```
src/
  app/App.tsx              routes and the signed-in guard; pages other than the dashboard are loaded on demand
  features/                authentication, dashboard, tests, reports, history, health-trends, profile, privacy, settings
  components/              layout (shell, navigation), common (states, cards, dialog), tests (stage tracker), reports (PDF download)
  services/                api-client + auth, patient, tests, reports, privacy: one function per real endpoint
  hooks/useLoad.ts         loading / error / retry; stale answers ignored; nothing cached
  utils/                   pure view logic: stages, report status, version chains, timeline
  types/api.ts             response shapes
  styles/app.css
tests/ unit/ integration/ e2e/
scripts/dev-backend/       disposable backend with synthetic data (development only)
deploy/proxy/              reference reverse-proxy templates
```

There are no `history` or `trends` services: the timeline is derived from tests and reports, and health trends calls
nothing because there is no data to ask for. There is no chart code for the same reason.

## Routes (all under `/app`)

`/portal/login`, `/portal/change-password`, `/portal/dashboard`, `/portal/tests`, `/portal/tests/:orderId`,
`/portal/reports`, `/portal/reports/:reportId`, `/portal/timeline`, `/portal/trends`, `/portal/profile`,
`/portal/privacy`, `/portal/settings`. Anything else leads to the dashboard (and so to sign-in).

## Session

`SessionProvider` asks `/portal/me` once. States: loading, authenticated, anonymous, password change required, error.
The API client announces a lost session or a required password change, and the provider drops the patient record.
The browser's cookie is the only credential; script cannot read it. Nothing is written to web storage.

## Decisions

- **Duplicate e-mail across hospitals:** after the password is proven, the patient chooses. Identities are never merged
  or picked automatically.
- **Identifiers in URLs** only select among the signed-in patient's own records; the server enforces ownership.
- **Status is derived, never guessed:** cancelled and failed quality check override progress; unknown states say unknown.
- **References** shown to patients are the first eight characters of an id, for quoting on the phone. They are not
  guaranteed unique and the hospital system may not be searchable by them.
- **No inline styles,** so the content security policy can forbid them.

## Patient report

The portal only downloads. The backend makes the file: `clinical/patient_report.py` (rules and PDF), tables
`patient_report_templates` and `patient_reports` (migration 0026), staff routes under `/review`. Findings are read from the
stored, hash-checked **signed** results; wording comes from approved templates; the PDF is made once, at approval, and stored
in the immutable store under `patient/`. The signed clinical report is not changed.
