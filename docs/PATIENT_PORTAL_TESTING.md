# Testing

Counts are from runs on 2026-12-08 on Windows 11, Node 24, Chrome (installed browser), PostgreSQL 16 in Docker.
All data is synthetic.

## Frontend

| Level | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | passes |
| Build | `npm run build` | passes (main bundle about 230 kB, 76 kB compressed) |
| Unit and component | `npm test` | 114 passed |
| Integration and security, real API | `npm run test:integration` | 28 passed, 1 skipped (rate limit, below) |
| Login rate limit | see below | 1 passed on 2026-12-07; not rerun since |
| Browser: desktop 1440×900, tablet 820×1180, Pixel 7 emulation | `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` | 69 passed (23 scenarios × 3) |
| Booking service | `PYTHONPATH=booking-service pytest booking-service/tests` | 30 passed (run in the dev image) |
| SOMA service | `PYTHONPATH=soma-service pytest soma-service/tests` | 6 passed (model replaced by a recorder) |

```bash
scripts/dev-backend/stack.sh up
npm run test:integration
npm run build && PLAYWRIGHT_CHANNEL=chrome npm run test:e2e
scripts/dev-backend/stack.sh api 10          # restart the API with the production login limit
GEPER_EXPECT_LOGIN_LIMIT=10 npx vitest run --config vitest.integration.config.ts tests/integration/rate-limit
scripts/dev-backend/stack.sh api
```

Tests change data (a lockout, a password change that is put back). Run `stack.sh up` again for a fresh database.

Browser tests fail on any page error, console error (other than the browser's own notice of a non-2xx answer) or request
to another host.

## Accessibility

Automated: axe-core, WCAG 2.0/2.1/2.2 A and AA rule tags, on sign-in (including refusal and hospital choice), forced
password change, every portal page, empty, error and withdrawn states, at all three sizes: **no violations**. Every
checked page also has no horizontal overflow. Keyboard checks: skip link, focus moving to content, visible focus,
Escape closing the dialog. In code: labelled controls, status text beside every colour, reduced-motion support.

Automated checks find only part of the problems. **Not done:** screen-reader testing (NVDA, VoiceOver, TalkBack),
200% and 400% zoom and text-spacing review, forced-colours mode, voice control, testing with patients, and a
conformance audit. **WCAG 2.2 AA conformance is therefore not claimed.**

## Not covered

Firefox, Safari and real phones; load and performance testing; penetration testing; a staging environment.

## Backend

Results are recorded in [PATIENT_PORTAL_ACCEPTANCE.md](PATIENT_PORTAL_ACCEPTANCE.md).

## Patient report

Backend `clinical/tests/test_portal_report_download.py`: template rules, reading of the signed findings, the two-person and
signing-approver checks, download refusals, tamper and outage cases, legal hold and retention. The wording in those tests is
test text. No test or person has judged whether the draft wording is clinically right.
