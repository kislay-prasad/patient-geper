# Deployment

**Nothing has been deployed.** No staging or production check has been performed.

## Order

1. Review and merge backend branch `patient-portal-backend`; deploy the backend first. It needs database migration `0026_patient_facing_reports` and `0027_patient_report_provenance` (run by the hospital DBA; see the backend's DBA runbook, 7g and 7h),
   and a caller that still sends `org_id` keeps working. The new portal needs the new backend.
   The hospital directory also needs migration `0028_hospital_directory` and its own service
   ([details](MY_GE_FILE_PHASE_3_HOSPITAL_DIRECTORY.md#to-run-the-service)); no Compose or bootstrap entry exists for it yet.
2. `npm ci` then `npm run build`; publish `dist/` under `/app/`.
3. Configure the reverse proxy from `deploy/proxy/` (nginx or Caddy).
4. Run the staging checks below with synthetic accounts.

## Requirements

- One HTTPS origin for `/app/`, `/portal/` and `/directory/`. No CORS.
- The proxy preserves `Host` (with port), overwrites `X-Forwarded-For`, forwards **only** `/portal/` and `GET /directory/` for patients, and
  sends the security headers in the templates. Staff access needs its own host or configuration.
- `CLINICAL_TRUSTED_PROXIES` set to the proxy, or every patient shares one throttle bucket.
- One API process, or an additional shared rate limit at the proxy (the built-in throttle is per process).
- Organisation phone and general e-mail filled in: the portal shows them wherever a patient must contact the hospital.
- Log retention for proxy and API logs.
- The backend's final-report store (S3) configured and reachable from the API that serves patients, with read access.
  Without it every download answers "temporarily unavailable".
- Patient-report wording clinically reviewed, then drafted by one Approver and approved by another in each hospital
  (backend `docs/patient_report/`). Until then, and until each report's patient version is approved, patients get no PDF.
  Reports released before this feature need a patient report made for them.
- The laboratory's verified name and address entered in the `frame` wording. **Never set
  `CLINICAL_PATIENT_REPORT_ALLOW_SYNTHETIC_DATA` in staging or production.**
- `CLINICAL_DEPLOYMENT_ENVIRONMENT` set to `production` or `staging` (unset also means production). The service refuses to
  start with the synthetic-data switch there.
- Verification records for each organisation, laboratory letterhead, signing clinician and patient, entered by an operator
  (`python -m clinical.data_provenance`, backend `docs/patient_report/README.md`). Until then no patient gets a PDF. This is a
  manual process with no screen; the hospital has to decide who does it and on what evidence.

## What was checked locally

The nginx templates were rendered and run with nginx 1.27 and a self-signed certificate in front of the development API:
configuration test passed; the app, deep links and logo served; `/portal/` proxied; sign-in set the cookie with its
flags; staff and documentation paths answered 404; each security header appeared once. The Caddy template was edited to
forward only `/portal/*` but **was not run**.

The `/directory/` rules were added later. The nginx template was run again in front of the development directory
service: listing and locations answered with the service's one-minute cache header and the security headers; `POST` was
refused; the Caddy rules **were not run**.

## Staging checklist (not done)

- [ ] TLS, redirect and HSTS on the real host name
- [ ] Sign-in, sign-out, password change, forced change
- [ ] Cross-patient and cross-hospital attempts refused
- [ ] Security headers and `no-store` seen from outside
- [ ] Throttle sees real client addresses
- [ ] Phone and tablet devices, Safari and Firefox
- [ ] Monitoring, alerting, backup and restore
- [ ] Rollback rehearsed
- [ ] Penetration test, accessibility audit, clinical wording and privacy sign-off

## Rollback

Serve the previous `dist/`. The previous combined UI sends `org_id`, which the new backend still accepts.
