# Deployment

**Nothing has been deployed.** No staging or production check has been performed.

## Order

1. Review and merge backend branch `patient-portal-backend`; deploy the backend first. It needs no database migration,
   and a caller that still sends `org_id` keeps working. The new portal needs the new backend.
2. `npm ci` then `npm run build`; publish `dist/` under `/app/`.
3. Configure the reverse proxy from `deploy/proxy/` (nginx or Caddy).
4. Run the staging checks below with synthetic accounts.

## Requirements

- One HTTPS origin for `/app/` and `/portal/`. No CORS.
- The proxy preserves `Host` (with port), overwrites `X-Forwarded-For`, forwards **only** `/portal/` for patients, and
  sends the security headers in the templates. Staff access needs its own host or configuration.
- `CLINICAL_TRUSTED_PROXIES` set to the proxy, or every patient shares one throttle bucket.
- One API process, or an additional shared rate limit at the proxy (the built-in throttle is per process).
- Organisation phone and general e-mail filled in: the portal shows them wherever a patient must contact the hospital.
- Log retention for proxy and API logs.
- The backend's final-report store (S3) configured and reachable from the API that serves patients, with read access.
  Without it every download answers "temporarily unavailable". Reports released without a stored PDF have none to give.

## What was checked locally

The nginx templates were rendered and run with nginx 1.27 and a self-signed certificate in front of the development API:
configuration test passed; the app, deep links and logo served; `/portal/` proxied; sign-in set the cookie with its
flags; staff and documentation paths answered 404; each security header appeared once. The Caddy template was edited to
forward only `/portal/*` but **was not run**.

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
