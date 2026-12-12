# Which GEPER backend this portal needs

This portal talks to the GEPER backend only through its web address. It does not share code with it.

| Portal | Backend repo | Backend branch | Needs migrations |
|---|---|---|---|
| `patient-portal-only` | `kislay-prasad/GEPER` | `master` (GEPER pull requests 105 and 109) | up to `0045_record_provenance` |

Not on `master` yet: patient-facing report summaries (old migration 0026). The development seed skips them when the
backend has no report templates. Branch `patient-portal-backend` (migrations up to 0030) is kept as a backup.

What the portal uses from the backend:

- Sign-in with email and password, emailed sign-in codes, Google sign-in, and the SMS sign-in code (off until configured).
- Reports, tests and the reason a test was cancelled (migration 0029).
- The hospital directory and the booking service.

If the backend changes one of these, update this file and the matching note in the GEPER repo
(`docs/PATIENT_PORTAL_VERSION.md`).

To run the local test stack, create the untracked file `.dev-stack-test-password` in the repo root with the
test password for the made-up accounts, then use `scripts/dev-backend/stack.sh`.
