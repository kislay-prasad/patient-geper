# Local GEPER Clinical backend (dev / frontend integration testing)

The REAL backend (`clinical.app:app`, FastAPI + PostgreSQL 16), run natively (no Docker), with seeded data.
**Everything here is throwaway local-dev material. Never reuse any of these passwords or secrets anywhere real.**

The backend checkout (`/home/user/kislay-prasad/geper`) is never modified; all state lives in `/home/user/geper-dev/`
(`DEV_ROOT`), outside both repositories.

## Quick start

```bash
cd scripts/dev-backend
./setup.sh                                   # once (idempotent): venv, secrets, PG cluster, roles, migrations 0001-0025
./start.sh                                   # postgres + uvicorn on http://127.0.0.1:8000  (idempotent)
/home/user/geper-dev/venv/bin/python seed.py # once: orgs, accounts, clinical data (state in $DEV_ROOT/seed.json)
./stop.sh                                    # stop API + postgres (data kept)
./reset.sh                                   # wipe ALL dev state (keeps venv); then setup/start/seed again
```

Health: `curl localhost:8000/healthz`, `curl localhost:8000/readyz`. OpenAPI/Swagger: `/docs`, `/openapi.json`
(enabled only because `CLINICAL_ENABLE_DOCS=1` is set by `start.sh`). Logs: `$DEV_ROOT/logs/{api,postgres}.log`.

Files: `lib.sh` (shared paths/env, sourced), `setup.sh`, `start.sh`, `stop.sh`, `reset.sh`, `seed.py`,
`dev_login.py` (login helper that handles TOTP).

## What setup.sh does (all with the backend's own tooling)

1. `python3 -m venv $DEV_ROOT/venv` + `pip install -r clinical/requirements.lock` (pinned; Python 3.13 works, the
   suite was written for 3.12). pip works through the sandbox proxy without any TLS workaround.
2. `scripts/clinical-secrets.sh --dir $DEV_ROOT/secrets --db-host 127.0.0.1 --no-platform` generates random role passwords
   and DSN files (never overwritten on re-run). `python -m clinical.key_custody split --generate` creates the two
   TOTP-key shares (D-09). `clinical_first_admin_password` is then overwritten with a KNOWN dev value (see below).
3. `initdb` as OS user `postgres` (initdb refuses root), `--auth-host=scram-sha-256`, listening on **127.0.0.1:5432 only**
   plus a unix socket in `$DEV_ROOT/run`. Database `clinical`.
4. `python -m clinical.bootstrap` (creates login roles `clinical_app`, `clinical_retention` and the tenant-bound
   `clinical_web`, `clinical_worker`, `clinical_auth`), `python -m clinical.migrate --migrate` (0001..0025), `--verify`.
   Same sequence as `clinical-init` in docker-compose.clinical.yml. The optional operator plane (`clinical_platform`,
   migration 0024) is deliberately NOT enabled (role stays NOLOGIN); the frontend does not need it.

## Ports and processes

| What | Where |
|---|---|
| API (uvicorn, 1 worker, plain HTTP) | `127.0.0.1:8000` (`API_HOST`/`API_PORT`), pid in `$DEV_ROOT/api.pid` |
| PostgreSQL 16 | `127.0.0.1:5432` (`PG_PORT`) + unix socket `$DEV_ROOT/run/.s.PGSQL.5432`, data `$DEV_ROOT/pgdata` |

## Environment variables

Set by `start.sh` for the API (secrets are read from `$DEV_ROOT/secrets/*`, like docker-entrypoint.sh does for `*_FILE`):

| Variable | Value | Why |
|---|---|---|
| `CLINICAL_WEB_DSN` | `postgresql://clinical_web:...@127.0.0.1:5432/clinical` | request role; DB binds the tenant from the session token (default "bound" mode; `CLINICAL_TENANT_MODE` NOT set to legacy) |
| `CLINICAL_AUTH_DSN` | `...clinical_auth...` | login routes only |
| `CLINICAL_TOTP_KEY_SHARE_A_FILE` / `_B_FILE` | `$DEV_ROOT/secrets/clinical_totp_key_share_{a,b}` | two-custodian key that encrypts stored TOTP secrets; API refuses to enrol MFA without it |
| `CLINICAL_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000` | **DEV-ONLY.** Additive allow-list for the origin guard (state-changing requests whose `Origin` host != `Host` get 403 `forbidden_origin`). Needed when the frontend dev server (Vite) calls the API directly cross-origin. Override via env if your frontend uses another origin. A same-origin Vite **proxy** (`/auth`, `/portal`, `/clinic`, ... -> 127.0.0.1:8000) needs none of this if it rewrites `Origin`/`Host` consistently (`changeOrigin: true`). |
| `CLINICAL_LOGIN_MAX_ATTEMPTS_PER_WINDOW` | `1000` | **DEV-ONLY.** Default is 10 per 60 s per source IP (429 beyond); an e2e suite would trip it. |
| `CLINICAL_ENABLE_DOCS` | `1` | **DEV-ONLY.** Exposes `/docs` and `/openapi.json` (off by default). |

Left at the backend defaults: no `CLINICAL_TRUSTED_PROXIES`, no artifact store (`CLINICAL_ARTIFACT_*`; final-report release
therefore fails closed -- see Limitations), password policy, lock-out (5 failures -> 30 min), session lifetimes, readyz cache.

`setup.sh`/`lib.sh` knobs: `DEV_ROOT`, `GEPER_SRC`, `PG_BIN`, `PG_PORT`, `API_HOST`, `API_PORT`, `DB_NAME`,
`DEV_FIRST_ADMIN_PASSWORD`.

## Cookies / origin notes for the frontend

* Staff session cookie: `clinical_session`; patient portal cookie: `clinical_patient_session`. Both
  `HttpOnly; Secure; SameSite=Strict; Path=/`, host-only. Chrome/Chromium/Playwright store and send Secure cookies on
  `http://localhost` / `http://127.0.0.1` (a secure context). curl does too. **Python `http.cookiejar` does NOT** (seed.py
  manages cookies by hand).
* SameSite=Strict means the cookie is only sent same-site: use `http://localhost:5173` -> `http://localhost:8000` (same site,
  different port) or a Vite proxy; do not mix `localhost` and `127.0.0.1`.
* Sessions can also be used as `Authorization: Bearer <cookie value>`.
* Login body: `{"email","password","totp_code"[,"org_id"]}` -> **204 empty body** + Set-Cookie. `org_id` is optional (resolved
  from the account); if the same email+password exists in several orgs the answer is 409 `organisation_choice_required`.
  All failures are an identical `401 {"detail":"Authentication failed."}`.
* `GET /auth/me` returns only `{"user_id","org_id"}` -- no role. `POST /portal/login` needs `{"email","org_id","password"}`.

## MFA (mandatory for staff) -- how it is handled

TOTP is **mandatory for every staff account, with no setting to disable it** (AUTH-15; the test-suite turns it off only by
monkeypatching a module constant). It is therefore NOT bypassed: seed.py enrols a real authenticator for every account through
the real flow (first admin: the one-time code printed by `clinical.provision`; others: Administrator
`POST /admin/users/{id}/mfa-enrolment-code`; then `/auth/enrol-second-factor/begin` + `/complete`, replacing the hand-over
password). Secrets + 8 backup codes are saved per account in `$DEV_ROOT/totp/<email>.json` (mode 600).

* Login therefore needs a `totp_code`. Get one: `venv/bin/python dev_login.py --code <email>` (prints a valid code), or
  `dev_login.py <email>` (logs in, prints the cookie JSON), or compute it yourself with the `secret` from the JSON
  (RFC 6238, SHA-1, 6 digits, 30 s).
* **Replay guard (important for e2e):** a code is accepted once per account and steps must strictly increase (window +-1
  step). Two logins of the same account inside ~30-60 s can fail with 401. `dev_login.py` tracks `last_step_used` in the
  JSON file and waits for a fresh step. In Playwright, log in ONCE per role (setup project) and reuse `storageState`.
  Backup codes (each usable once as `totp_code`) are the escape hatch.
* Approver / Administrator role grants need a fresh `totp_code` of the granting Administrator (step-up).
* Other step-up actions (e.g. MFA recovery, report sign-off) also need a fresh code; same replay rules (not exercised here).

## Seeded data

Org ids are generated per seeding; they are printed by `seed.py`, stored in `$DEV_ROOT/seed.json` (together with every
entity id) and listed here for the CURRENT run (re-seeding after `reset.sh` produces new ids):

| Org | Name | org_id |
|---|---|---|
| A | Dev Hospital A | `66979c21-1377-48c5-bc7f-477f3287fb02` |
| B | Dev Hospital B | `602ab325-a14c-4784-85a0-fc7077860989` |

Staff (password policy: >= 12 chars, not common, not containing e-mail/org name; all below satisfy it):

| Org | Email | Role | Password |
|---|---|---|---|
| A | admin@org-a.geper.test | Administrator | `Geper-Dev-Admin-A-2026!` |
| A | orderer@org-a.geper.test | Orderer | `Geper-Dev-Orderer-A-2026!` |
| A | lab@org-a.geper.test | Lab technician | `Geper-Dev-Lab-A-2026!` |
| A | interpreter@org-a.geper.test | Interpreter | `Geper-Dev-Interpreter-A-2026!` |
| A | approver@org-a.geper.test | Approver (basis recorded) | `Geper-Dev-Approver-A-2026!` |
| A | auditor@org-a.geper.test | Auditor | `Geper-Dev-Auditor-A-2026!` |
| B | admin@org-b.geper.test | Administrator | `Geper-Dev-Admin-B-2026!` |
| B | orderer@org-b.geper.test | Orderer | `Geper-Dev-Orderer-B-2026!` |

All staff need `totp_code` (see MFA). Patient portal logins (no MFA):

| Org | Email | Patient | Password |
|---|---|---|---|
| A | asha.verma@patient.geper.test | Asha Verma | `Geper-Dev-Patient-A-2026!` |
| B | meera.nair@patient.geper.test | Meera Nair | `Geper-Dev-Patient-B-2026!` |

Clinical data (created through the API as the proper roles):
* Org A: tests "BRCA1/2 hereditary cancer panel" and "Cardiomyopathy panel" (GRCh38); patients Asha Verma and Rohan Iyer;
  one consent each (scope `testing`); Asha's order is **placed**, with a received blood sample and QC **passed**
  (portal stages: order/sample/qc completed); Rohan's order is a **draft**.
* Org B: test "Org B exome panel"; patient Meera Nair with consent and a placed order.

## Verified with curl (cookie jar, `-b/-c`)

`POST /auth/login` -> 204 for all 8 staff accounts; `GET /auth/me` -> 200 `{"user_id","org_id"}`;
`GET /clinic/patients` as Orderer A -> 200 `total: 2`, as Orderer B -> 200 `total: 1` (tenant isolation);
`POST /portal/login` -> 204 for both patients; `GET /portal/me` -> 200 patient record; `GET /portal/me/tests` -> 200.
A request with `Origin: http://evil.example` -> 403; `Origin: http://localhost:5173` -> accepted.

## Not done / limitations / things that did not work

* Not seeded (needs genome analysis data, the signing flow and the S3 final-artefact store, none of which exist locally):
  analysis results, reports, review/approval, final signed PDFs (`/review/.../final-report`, release) -- with no
  `CLINICAL_ARTIFACT_STORE` configured a report release fails closed by design. The Interpreter/Approver/Auditor accounts exist and log in
  but have nothing to review. `/clinic/patients/{id}/genome/*` returns no data.
* The platform/operator plane (`clinical.platform_app`, hospital invitation flow) is not started.
* Single uvicorn worker (the login throttle is per process); the DB is not tuned or backed up.
* `seed.py` is idempotent only via its state file; if it dies half way, run `reset.sh` and start over.
* Python 3.13 instead of the tested 3.12: no incompatibility observed during setup, migration or the API calls above.
