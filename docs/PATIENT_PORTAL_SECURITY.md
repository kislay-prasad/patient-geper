# Security

This lists controls that exist and work that remains. **It is not a claim of compliance with any law or standard**, and
no independent security review or penetration test has been carried out.

## Controls

| Area | Control | Where checked |
|---|---|---|
| Identity | Derived from the server-side session only; no client identifier is trusted | integration `security.test.ts`, backend tests |
| Ownership and tenancy | Session-bound queries under database row-level security | same-hospital and cross-hospital isolation tests |
| Unreleased reports | Not listed, not readable | integration |
| Report PDF | Own released, not withdrawn reports only; bytes checked against the hash recorded at sign-off; streamed by the API, never a storage link; every request audited | backend `test_portal_report_download.py`, integration, browser |
| Session cookie | HttpOnly, Secure, SameSite=Strict, `Path=/portal` | integration, nginx check |
| CSRF | SameSite plus server Origin check | integration |
| Sign-in | One generic refusal; lockout; per-source throttle; fixed password-hashing work; choice offered only after the password is verified | backend `test_portal_email_login.py`, integration |
| Passwords | Server policy (12+ characters, blocklist); assigned passwords must be replaced; malformed requests are never echoed | backend, integration, browser |
| Caching | `no-store` on portal answers; fetches use `cache: "no-store"` | integration |
| Security headers | set by the reverse proxy, not the API (existing backend decision AUTH-11) | nginx template run locally |
| Browser storage and logs | No web storage, no `console`, no analytics, no third-party requests | unit guard, browser tests |
| Injection into the page | React escaping, no raw HTML, CSP without inline script or style | unit guard; CSP active in browser tests |
| Errors | Plain-language messages; server text shown only for password rules | unit, browser |
| Staff surface | Not in the application; reference proxy forwards only `/portal/` | unit guard, browser, nginx check |
| Dependencies | `npm audit`: 0 known vulnerabilities on 2026-12-07 | run again before each release |

## Behaviour to be aware of

- The 409 hospital choice reveals hospital names to someone who already knows a working e-mail and password.
- With e-mail-only sign-in, one wrong password counts against every account with that address (up to three).
- Someone who knows a patient's e-mail can lock that account for 30 minutes by entering wrong passwords.
- Reverse-proxy logs contain test and report identifiers in paths; apply a retention policy.
- The page can show records until the next request notices an expired session; there is no client-side idle timer.

## Known weaknesses

See the security list in [PATIENT_PORTAL_BACKEND_GAPS.md](PATIENT_PORTAL_BACKEND_GAPS.md): in-memory throttling, no
patient second factor, unaudited non-report reads, unverified e-mail, 20-session cap.

## Compliance work remaining

Applicable-law assessment (for example India's DPDP Act, GDPR or HIPAA, depending on where patients are); data
protection impact assessment; privacy notice and lawful basis; retention and deletion rules; processor agreements;
independent penetration test; incident response and breach notification process; access review; backup and recovery
test; clinical safety review of patient-facing wording; accessibility conformance audit.
