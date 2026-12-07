# Patient portal — reverse-proxy security requirements, configuration and verification

Companion to `PATIENT_PORTAL_DEPLOYMENT_ARCHITECTURE.md` (read its headline first: the **actual proxy is not identified** by the
repositories). This resolves **gap #14** of `PATIENT_PORTAL_FINAL_QA.md`.

> **Correction to the earlier QA wording.** Gap #14 was recorded as a *backend* gap. The backend's own documents show it is a
> **deliberate founder decision (AUTH-11)**: the API sets none of these headers and adds no middleware; they are the
> **TLS-terminating proxy's** job. It is therefore a **deployment requirement**, not a defect to be fixed in the API — and it is
> *unmet by every environment in the repositories*, so it stays a go-live blocker until a proxy sets the headers **and they are observed**.

## 1. Required behaviour

### 1.1 Headers — API (`/auth /clinic /admin /portal /lab /review /exceptions`, health, and every proxy-generated error)
| Header | Value | Why | Notes |
|---|---|---|---|
| `Cache-Control` | `no-store` (exactly **one** value) | patient data must never be kept by a browser, bfcache or intermediary | the API sets it itself on a few routes — hide the upstream one (`proxy_hide_header`) so the client sees one value. **Never** on static hashed assets (see 1.2). |
| `Pragma` | `no-cache` | legacy HTTP/1.0 caches | optional |
| `X-Content-Type-Options` | `nosniff` | no content-type guessing | backend spec |
| `Strict-Transport-Security` | staging `max-age=300` → production `max-age=31536000; includeSubDomains` | HTTPS only | `includeSubDomains` applies to the **whole domain** — a domain-owner decision (backend checklist P3); ramp up before committing to a year; no `preload` |
| `X-Frame-Options` | `DENY` | no framing | backend spec |
| `Content-Security-Policy` | `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'` | JSON never needs to execute; frame protection through CSP | |
| `Referrer-Policy` | `no-referrer` | URLs carry report/test identifiers; the portal has no external links | |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()` | switch off powerful features | |
| `Cross-Origin-Resource-Policy` | `same-origin` | | |
| *(never)* | `Access-Control-Allow-*` | **no CORS and no wildcard** — UI and API share one origin | the checker fails if present |

### 1.2 Headers — static frontend (`/app/*`)
| Item | Value |
|---|---|
| `X-Content-Type-Options`, `Strict-Transport-Security`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` | as above |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'` — **no `unsafe-inline`, no `unsafe-eval`, no wildcard, no third party** |
| `Cross-Origin-Opener-Policy` / `-Resource-Policy` | `same-origin` |
| `Cache-Control` — `/app/assets/*` (content-hashed) | `public, max-age=31536000, immutable` (**not** no-store: they carry no patient data) |
| `Cache-Control` — `index.html` and every client-side route | `no-cache` (revalidate, so a new release is picked up) |
| Unknown asset | a real `404`, never the SPA shell |

**Why this CSP is safe (evidence, not assumption).** The build has one external script, one external stylesheet, no inline
script/style, no `eval`, no third-party origin (`npm run verify:dist` now fails on an inline script/style/handler). React sets
`style=` through the CSSOM, which `style-src 'self'` does not block. Result with this exact policy in force: the whole real-browser
suites pass through **both** stand-ins — `portal.mjs` **144/144** and `portal-qa.mjs` **90/90** (Chromium), with a check that the browser reported **zero CSP
violations**. (The only thing the policy broke was one of *our own test helpers* that injected an inline `<style>`; it now uses the CSSOM.)
Any future inline script, `<style>`, third-party font/analytics or `eval` will be blocked — keep it that way; do not "fix" a violation by adding `unsafe-inline`.

### 1.3 Other requirements
* **Cookies:** the proxy must pass `Set-Cookie` through **untouched** — no `proxy_cookie_*`, no rewrite, no `Domain`. Required attributes (observed by the checker): `clinical_patient_session`, `HttpOnly; Secure; SameSite=Strict; Path=/portal`, host-only, session cookie.
* **Origin / CSRF protection must survive the proxy:** forward `Host` **unchanged including the port** (nginx `$http_host`, **not** `$host`); never forward `X-Forwarded-Host` from the client; do not add `Origin` rewriting. Verified: a foreign `Origin` on a write → `403` through both stand-ins, and the session stays alive.
* **Client address:** the proxy **overwrites** `X-Forwarded-For` with the address it saw (`$remote_addr`), single line; set the API's **both** trust lists (`CLINICAL_TRUSTED_PROXIES`, `FORWARDED_ALLOW_IPS`) to the proxy's explicit address — never `*`/`/0` (the API refuses to start). If a CDN sits in front, the proxy must first restore the real client address from the CDN's header **from the CDN's published ranges only**, or login throttling and audit attribution will see the CDN.
* **Exposure:** the API is reachable **only** through the proxy (loopback/private network + firewall). `/docs`, `/redoc`, `/openapi.json` stay off and unrouted (the reference configs 404 them even if the backend has them on, as the dev backend does).
* **Host restriction:** only the staging/production host name is served; any other `Host` is refused (nginx `ssl_reject_handshake`; Caddy serves only the named site).
* **Limits:** request body ≈ 1 MiB (the portal sends < 1 kB): oversize → `413` with the headers.
* **Logs:** no query string, cookies, `Authorization`, referer or bodies (`log_format geper_min`); paths still contain report/test identifiers → PHI retention policy.
* **Health endpoints** readable only from the monitoring address, `GET` only.
* **Errors:** the headers must be on **every** answer including proxy-generated 400/404/413/5xx (nginx `always`; Caddy `handle_errors`).

## 2. Decisions a human must make (not assumed)
1. Which proxy product (A or B below, or the hospital's own; C if a CDN fronts it). 2. HSTS value, `includeSubDomains`, and the date to move from `max-age=300` to a year. 3. Whether `/` redirects somewhere. 4. Whether the proxy also rate-limits `/portal/login` (the API's throttle is per process and resets on restart). 5. Whether a CDN/WAF exists.

## 3. Option A — nginx (primary reference; the product the backend team verified)
Files: `deploy/proxy/nginx/geper-patient-portal.conf.template`, `geper-headers-api.conf.template`, `geper-headers-app.conf.template`.
Render the `@PLACEHOLDERS@` (listed at the top of the main file) and `include` the result in `http {}`. nginx-specific points that the work confirmed or that are easy to get wrong:
* `add_header` in a `location` **replaces** the `server`-level ones → each location `include`s a header snippet (an inherited header silently vanishing is exactly what the checker would catch).
* `always` is required for headers on 4xx/5xx and nginx-generated errors; `proxy_hide_header Cache-Control` keeps a single value.
* `proxy_set_header Host $http_host;` (keeps the port). `X-Forwarded-For $remote_addr` (overwrite). `X-Forwarded-Host ""`.
* `http2 on;` needs nginx ≥ 1.25.1 (`listen … ssl http2;` before) — left as a comment so the file loads on 1.24 (the stand-in version).
* `alias` + `try_files … /app/index.html` serves the SPA fallback; the hashed-asset location returns a real 404.
* Unknown `Host`: `ssl_reject_handshake on;` in a default server (an IP-literal client has no SNI and is therefore refused — use a host name).

## 4. Option B — Caddy (alternative)
File: `deploy/proxy/caddy/Caddyfile.template`. Equivalent behaviour; defaults help (automatic HTTP→HTTPS, original `Host` passed through). **Defects found in my first draft by the automated checker, now fixed in the template** — they are the kind of mistake the checker exists for:
1. In Caddy 2.6.2 a `>Header` line **inside** a `header { }` block is taken literally as a header named `>Header` — `Cache-Control` was **absent from every patient response** (all `/portal/*` checks failed). Inside a block that also deletes a header the block is already deferred, so plain `Cache-Control "no-store"` replaces the upstream value.
2. Errors Caddy generates (upstream error, body too large) carried **no** headers → added `handle_errors { import api_headers … }`.
3. `request_body max_size` on a proxied route answers **502**, not 413, in 2.6.2 → an explicit `header_regexp` matcher returns `413` for declared bodies ≥ 1,000,000 bytes (the `request_body` cap remains for chunked bodies).
4. `servers { trusted_proxies … }` is not accepted by 2.6.2 → omitted (Caddy then trusts no forwarded header, which is what an edge proxy wants).
Newer Caddy versions may behave differently — re-run the checker after any upgrade.

## 5. Option C — a CDN / Cloudflare in front (guidance only; **untested, nothing in the repositories shows one exists**)
Not configured, not inspected, no account touched. If one is introduced, treat it as an additional hop **in front of option A/B**, and verify with the checker against the **public** URL:
* Do not cache API paths (`/auth /clinic /admin /portal …`): a "bypass cache" rule for them; honour origin `Cache-Control` for static; no "cache everything"; disable HTML/JS rewriting features (auto-minify, email obfuscation, script injection) — they alter the bytes the CSP and integrity assume.
* TLS: HTTPS-only, origin connection encrypted **and verified** (no "flexible" mode); HSTS set at **one** layer only (avoid two different values).
* Client address: the CDN passes its own client-IP header; the origin proxy must trust it **only from the CDN's published address ranges**, and `CLINICAL_TRUSTED_PROXIES` must name the origin proxy only.
* Headers may be added by the CDN instead of the origin proxy — acceptable only if the checker **observes** them on the public URL on every category (including 404/413 and the API).
* A Worker or static-asset host for `dist/` must still end up **same-origin** with the API (route `/portal` etc. to the origin on the same host name), and must preserve the cookie and `Host/Origin` behaviour. Not designed here: it needs the deployer's actual account layout.

## 6. Verification matrix (what `scripts/check-proxy-headers.mjs` observes)
"Headers" = `Cache-Control: no-store` (API only), `X-Content-Type-Options`, `Strict-Transport-Security` (≥ 300 staging / ≥ 31536000 production), frame protection (+ CSP `frame-ancestors 'none'`), `Referrer-Policy`, `Permissions-Policy`, **no** `Access-Control-Allow-*`, no `X-Powered-By`/Server version. A header counts as verified **only when seen in the response**.

| Endpoint / category | Verified by the checker (observed) |
|---|---|
| transport | URL is https; TLS 1.2/1.3; certificate chain and host name verified (not in `--insecure-local`); certificate not near expiry; plain HTTP only redirects to https with no content |
| `/portal/login` (failure) | 401, headers, **no** session cookie |
| `/portal/login` (success) | 204, headers, cookie `HttpOnly; Secure; SameSite=Strict; Path=/portal`, no `Domain`, no `Max-Age`/`Expires` (value never printed) |
| `/portal/me` (also unauthenticated → 401) | 200/401, no-store + headers, cookie not re-issued |
| `/portal/me/tests`, `/portal/me/reports`, `/portal/me/trends` | 200, no-store + headers |
| `/portal/me/reports/{id}` (and an invalid id) | 200/410 and 4xx (never 5xx), no-store + headers |
| `/portal/logout` | foreign `Origin` → 403 with headers and the session survives (Origin protection through the proxy); own `Origin` → 204 with headers; **the old cookie then gets 401** (server-side invalidation) |
| static shell `/app/portal/login` | 200 html, headers, CSP (`default-src`/`script-src 'self'`, no `unsafe-eval`, no script `unsafe-inline`, no wildcard), revalidating cache |
| static JS / CSS assets | 200, right content type, headers, **long immutable cache and not no-store** (WARN if not), missing asset → real 404 |
| proxy-generated 404 and 413 | headers present on errors the proxy generates itself |
| CORS | cross-origin preflight and a foreign-`Origin` GET are not granted |
| docs | `/docs`, `/redoc`, `/openapi.json` → 404 |
| **Not observable by the script (SKIP, human step in the staging checklist)** | `X-Forwarded-For` attribution in `audit_log` (needs a DBA read), API unreachable except via the proxy (needs a second host), unknown `Host` refused (needs a second name), HSTS preload decision, real certificate authority/chain trust beyond Node's store |

Usage (credentials of a **synthetic** account via environment; never printed; response bodies never printed or stored):
```bash
PORTAL_ORG_ID=… PORTAL_EMAIL=… PORTAL_PASSWORD=… \
node scripts/check-proxy-headers.mjs --base https://<staging-host> --http-base http://<staging-host> --profile staging --json staging-headers.json
node scripts/check-proxy-headers.mjs --base https://<prod-host> --profile production      # HSTS >= 1 year; run only on go-live day with a synthetic account
```
Exit `0` = no FAIL, `1` = a FAIL, `2` = unusable input/unreachable. `--insecure-local` is accepted **only** for `localhost`/`127.0.0.1` and stamps the run "LOCAL STAND-IN — NOT a staging verification".

## 7. Evidence so far (be precise about what it is)
| Run | Result |
|---|---|
| Checker vs **bare dev backend** (no proxy) — negative control | **FAIL** (exit 1): no https, no headers on any category — reproduces gap #14 on real HTTP |
| Checker vs **nginx 1.24.0 stand-in** (`scripts/proxy-standin/nginx-standin.sh`, localhost, self-signed) | **185 PASS, 0 FAIL, 2 WARN** (self-signed cert not verified; cert < 14 d), 3 SKIP — `docs/evidence-proxy/standin-nginx-1.24.json` |
| same vs **Caddy 2.6.2 stand-in** | **185 PASS, 0 FAIL, 2 WARN, 3 SKIP** — `docs/evidence-proxy/standin-caddy-2.6.2.json` (after the four fixes in §4) |
| Mutation test: delete `Cache-Control` and HSTS from the nginx API snippet, reload | checker **FAIL**s every API category, exit 1; restored → pass |
| `--profile production` against the staging HSTS (`max-age=300`) | FAIL, as intended |
| Real-browser suites through each stand-in with the strict CSP | `portal.mjs` 144/144, `portal-qa.mjs` 90/90 (with browser-side assertion of `no-store`, `nosniff`, HSTS, CSP on `/portal/me/tests`), **0 CSP violations** |

**None of this is a staging or production verification**: the proxies were local, the certificate self-signed, the host `localhost`, the upstream the dev backend. *Configured but not verified* for any real environment until the checker passes against the real HTTPS staging URL (see the staging checklist).

A defect found in my **own earlier test** while doing this: the QA suite's "headers as received by the browser" line used `waitForLoadState('networkidle')` after a client-side login, which returns immediately (no new page load), so it never captured the response and printed `(none)` regardless of the real headers. It now waits for the specific response (and asserts when `EXPECT_PROXY_HEADERS=1`). The gap-#14 finding itself did not depend on that line: it was established independently by a per-request header probe, `curl`, and the checker's negative control.
