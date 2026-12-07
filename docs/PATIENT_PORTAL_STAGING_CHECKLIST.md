# Patient portal — staging checklist (reproducible, for a human to execute)

**Nothing in this checklist has been executed against a staging environment.** No staging host, proxy, certificate or database exists
in the repositories, and nothing was deployed. Each line is a step a person with the right access performs and signs. "A" = an
automated check exists (run it, attach its output); "H" = a person must do it by hand.

Rules for every step: **synthetic test accounts and synthetic data only** (no real patient, no production credentials); never paste a
password, cookie, token or response body into a ticket; staging database **isolated** from production and from the development database;
the dev fixtures' SQL seeding (`scripts/dev-backend/seed_portal.py`, executed as the database owner) is **not** to be run on a shared
staging database without the DBA's approval — use the application's own paths (see 5.0).

Record per line: ☐ done · who · date · evidence link. Evidence = the saved output of the named command.

## 0. Decisions and prerequisites (blockers if blank)
| # | Item | Who | Evidence |
|---|---|---|---|
| 0.1 | Proxy product chosen (nginx / Caddy / the hospital's / CDN+origin proxy) — see PROXY_SECURITY §2 | H | |
| 0.2 | Staging host name, parent-domain/HSTS decision (`includeSubDomains`?) | H | |
| 0.3 | Owner of each hop identified (DNS, CDN, proxy, API host, database) | H | |
| 0.4 | Synthetic accounts created: patient **A** (org 1), patient **B** (org 1), patient **C** (org 2), one staff account per realm needed for 3.x | H | list of ids only |

## 1. Infrastructure
| # | Step | Who | Expected / evidence |
|---|---|---|---|
| 1.1 | Separate staging host name (not the production name; not a sub-path) | H | DNS record screenshot/record |
| 1.2 | HTTPS certificate issued by a CA the browsers trust, covering exactly the staging host; renewal owner named | H | `openssl s_client -connect HOST:443 -servername HOST </dev/null 2>/dev/null \| openssl x509 -noout -subject -issuer -dates` |
| 1.3 | Render the chosen proxy template (`deploy/proxy/…`) with the real placeholders; the file is reviewed by a second person; `nginx -t` / `caddy validate` is clean | H | config diff + validator output |
| 1.4 | Build the frontend from the reviewed commit: `npm ci && npm run build && npm run verify:dist` (fails on dev URL/credential/source map/console call/inline script) | A | `OK: … ` line; commit hash |
| 1.5 | Publish `dist/` at `/app/` **on the same origin** as the API | H | `curl -sI https://HOST/app/portal/login` → 200 |
| 1.6 | API upstream reachable **only** from the proxy: published on loopback/private network; from **another host** `curl http://<api>:8000/readyz` must fail | H | the failed connection output |
| 1.7 | API environment: `CLINICAL_TRUSTED_PROXIES` = the proxy's explicit address(es) (never `*`/`/0`), `FORWARDED_ALLOW_IPS` the same; `CLINICAL_ENABLE_DOCS` unset; **not** the dev-only relaxed login limit; `/readyz` answers `ready` | H | redacted env + `/readyz` output |
| 1.8 | **Database isolation:** staging database/cluster is not shared with production or development; the backend's own test suite is **never** pointed at it (it resets cluster-wide role passwords) | H | DBA sign-off |
| 1.9 | Logging: proxy access log excludes query string, cookies, Authorization, referer, bodies; retention per PHI policy; app logs reviewed for credentials | H | log format + one sample line (redacted) |
| 1.10 | Environment variables hold no secret in the frontend (the bundle has none) and none in committed files | A | `npm run verify:dist` |

## 2. Automated header / cookie / cache verification (run against the real HTTPS URL — this is the step that turns "configured" into "verified")
```bash
PORTAL_ORG_ID=<synthetic org> PORTAL_EMAIL=<synthetic patient A> PORTAL_PASSWORD=<…> \
node scripts/check-proxy-headers.mjs --base https://<staging-host> --http-base http://<staging-host> --profile staging --json staging-headers.json
```
| # | Requirement | Who | Expected |
|---|---|---|---|
| 2.1 | Exit code `0`, **0 FAIL**; every WARN explained in writing; **no `--insecure-local`**; the TLS lines say "certificate chain and host name verified" | A | saved console output + JSON |
| 2.2 | The matrix in PROXY_SECURITY §6 is all PASS: `/portal/login` (cookie attributes, no cookie on failure), `/portal/me`, `/tests`, `/reports`, `/reports/{id}`, `/trends`, `/logout` (invalidation), static shell/assets caching, 404/413 error headers, no CORS, docs 404 | A | |
| 2.3 | The three SKIPs are done by hand below (2.4–2.6) | H | |
| 2.4 | Client address: two failed logins from one client with `-H 'X-Forwarded-For: 6.6.6.6'`; the DBA reads `audit_log.ip_address` (read-only): it is the **client's real address, not 6.6.6.6**; a second client has its own throttle bucket | H | DBA query result (counts/addresses only) |
| 2.5 | Unknown `Host` refused: `curl -sk --resolve other.invalid:443:<IP> https://other.invalid/` fails/refuses; `curl -s -H 'Host: other.invalid' http://<IP>/` is dropped | H | |
| 2.6 | HSTS: a first run with `max-age=300`; after the soak period, set the production value and re-run with `--profile production` | H | |
| 2.7 | Browser view (Chromium **and** Firefox **and** Safari/WebKit): DevTools → Network → Response headers of `/portal/me/tests` show `cache-control: no-store`; Console shows **no CSP violation**; back button after sign-out shows the login page, not patient data | H | screenshots (patient data redacted) |

## 3. Authentication (in a real browser, on the staging URL)
| # | Step | Expected |
|---|---|---|
| 3.1 | Patient A signs in at `https://HOST/app/portal/login` | lands on Home; name shown |
| 3.2 | Invalid login (wrong password; unknown email; wrong hospital id) | identical generic message each time; no cookie set; no hint which part was wrong |
| 3.3 | Lockout messaging: 5 wrong passwords on a **throwaway** account | message mentions possible lock; account locked (staff can see/unlock); never test on the shared fixture account |
| 3.4 | Session persistence: reload, new tab, close/reopen tab | stays signed in while the session lives; cookie is a session cookie (cleared when the browser closes) |
| 3.5 | Cookie attributes (DevTools → Application → Cookies): `clinical_patient_session` `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/portal`, no `Domain`; **no** patient cookie visible to `document.cookie` | matches |
| 3.6 | Session expiry: let a session pass the server's absolute expiry **or** end it server-side (staff "disable login" then re-enable) while the SPA is open | next action → login page with "session expired"; no patient data left on screen |
| 3.7 | Logout: Sign out; press Back; open `/app/portal/dashboard` directly; replay the old cookie with `curl` | login page; no data; old cookie → 401 (`check-proxy-headers` also proves the last) |
| 3.8 | Password change on a throwaway login: dialog confirms; wrong current password rejected without ending the session; success → signed out everywhere, old password dead, new works | as stated; login page explains |
| 3.9 | Too many live sessions (>cap) | a new sign-in is refused with the generic message; signing out elsewhere fixes it (known backend behaviour, gap #11) |

## 4. Privacy and security
| # | Step | Expected |
|---|---|---|
| 4.1 | Cross-patient denial: patient A opens patient B's **report id** (obtain it from the DB/test data, never from A's data) at `/app/portal/reports/<id>` and via `curl` with A's cookie | "could not be found"; A **stays signed in**; `curl` gives the same generic answer as for a random id |
| 4.2 | Cross-organisation denial: same with patient C's (other org) report id | identical |
| 4.3 | Staff/patient separation: a patient session on `/clinic/patients`, `/admin/users`, `/auth/me`, `/lab/…`, `/review/…` (curl with the patient cookie) | all refused (401/403), no data. A staff cookie on `/portal/me*` | refused |
| 4.4 | A staff browser session and a patient session in the **same browser profile** at once | independent: signing out of one does not affect the other; each cookie only goes to its own paths |
| 4.5 | CSRF/Origin: `curl -X POST https://HOST/portal/logout -H 'Origin: https://evil.example' -b <patient cookie>` | `403 forbidden_origin`; session still alive. Through the proxy, a normal in-page sign-out works (proves `Host` is preserved) |
| 4.6 | Foreign `Sec-Fetch-Site: cross-site` on a write | `403` |
| 4.7 | `Cache-Control: no-store` on every patient response; static assets long-cached | from 2.x; also check a **CDN/edge cache status header** (if any) shows BYPASS/DYNAMIC on `/portal/*` |
| 4.8 | Security headers on every category incl. errors | from 2.x |
| 4.9 | No sensitive browser logs: DevTools Console during a full session | no password, cookie, token, full identifier |
| 4.10 | Error bodies leak nothing (no stack trace, SQL, file path, bucket) when malformed ids/bodies are sent | the hostile-input list in `tests/integration/portal.test.ts` ("error bodies reveal nothing internal") adapted to `curl`, or run that suite against staging **only if** the DBA agrees (it is read-only apart from refused requests) |
| 4.11 | Internal identifiers: lists show short references; full ids only after "Show full reference"; URL paths still contain ids (log policy) | |

## 5. Patient workflows (synthetic data)
**5.0 Staging data.** Create the fixtures through the application's own flows where possible: patients and logins by staff/admin, orders, sample accession and QC through the API; report release needs the artefact store and two-person approval — if staging has them, use them; if not, ask the DBA to insert the *synthetic* release-side rows exactly as `scripts/dev-backend/seed_portal.py` documents, and **record that they were inserted by SQL**. The Playwright suites (`tests/e2e/portal*.mjs`) read the dev fixture files and are **not** runnable against staging as they stand; the manual steps below stand in until a staging seed exists.

| # | Scenario to create | What to verify in the portal |
|---|---|---|
| 5.1 | Patient with 0 orders | Home/My tests/My reports/History show honest empty states; counts 0 |
| 5.2 | Test in progress (partly through the six stages) | Home counts; My tests card + six-step tracker equals the backend stages; detail page |
| 5.3 | Test whose **QC failed** | "Quality check failed" badge, alert on Home, never drawn as success; not counted as in progress/completed |
| 5.4 | **Cancelled** order | "Cancelled", 0 steps, not counted as in progress |
| 5.5 | Reported test with a **released** report | Completed count; report in My reports and on the test; detail shows release date; download shows the **unavailable** statement (no file link) |
| 5.6 | **Amended** report (original superseded) | both versions listed with Superseded/Amended; "Report history" shows Version 1 → 2 with Current/Superseded; links work |
| 5.7 | **Withdrawn** report | red notice on Home; list item "Withdrawn <date>"; detail shows the withdrawal notice (410), not counted in "Reports available" |
| 5.8 | Report history chain with a retraction | "Retracted" notice |
| 5.9 | Profile ("My details") | name, DOB+age, sex; contact "Not shown"; no internal ids |
| 5.10 | History timeline | marks match events; table equals chart; "not a graph of results" banner |
| 5.11 | Responsive: 390 / 768 / 1024 / 1440 px (real phone + a tablet if available) | no horizontal scroll, nav reachable, dialog usable |
| 5.12 | Version-info failure (block `/portal/me/trends` with a DevTools request block) | warning banner on reports pages; clears on retry |

## 6. Browser and assistive-technology matrix (human)
| # | Item | Status in the repository |
|---|---|---|
| 6.1 | Chromium (desktop + Android Chrome) | automated suites pass locally; repeat 3.–5. manually on staging |
| 6.2 | **Firefox** | **never tested** (could not be installed here) — run `BROWSER=firefox` suites where available + the manual steps |
| 6.3 | **Safari / WebKit (macOS and iOS)** | **never tested** — especially `Secure` cookies, `SameSite=Strict` and the native `<dialog>` |
| 6.4 | Screen reader: NVDA+Firefox/Chrome, VoiceOver (macOS/iOS), TalkBack: sign-in, Home, test tracker, report detail, password dialog, route-change announcement, timeline table | **never tested** |
| 6.5 | Keyboard-only and 200 % zoom pass on staging | automated locally; repeat by hand |

## 7. Sign-off
Staging is accepted for the portal only when: section 2 has 0 FAIL on the **real HTTPS URL**, 3–5 are ticked with evidence, 6 is done or the gaps are accepted in writing, and `PATIENT_PORTAL_GO_LIVE_READINESS.md` blockers B1–B7 are updated with links to that evidence. Attach: commit hash, proxy config diff, `staging-headers.json`, screenshots, DBA read-only queries. **Do not change production DNS, CDN or environment variables as part of staging.**
