# Patient portal — deployment architecture (what the evidence establishes, and what it does not)

> **Headline: the repository evidence does NOT identify the reverse proxy, CDN, hosting platform or hostnames that will serve the
> patient portal.** No deployment file of any kind exists in the frontend repository, and neither repository contains any Cloudflare,
> Worker, Caddy, Traefik, HAProxy or hosting-platform configuration. The only proxy named anywhere is **nginx, and only as the
> engineering stand-in the backend team verified against** — the backend's own documents say that the hospital's proxy "has not been
> seen, configured or tested". This document therefore states what is **determined**, what is **unknown**, and what this work
> **prepared** (reference configuration for two proxies, clearly labelled as templates). Nothing here was deployed.

Scope: patient portal only. Frontend branch `claude/epic-wright-i6c7k4`; backend inspected **read-only** at `29eac0c` (`kislay-prasad/geper`, never modified).

## 1. What was inspected

| Source | Result |
|---|---|
| Frontend repo, every tracked file (`git ls-files`, then a text search of the working tree) for `wrangler`, `cloudflare`, `nginx`, `caddy`, `traefik`, `haproxy`, `docker`, `compose`, `vercel`, `netlify`, `render`, `fly`, `_headers`, `_redirects`, `.github`, `Procfile`, k8s/helm/terraform | **No deployment file and no mention.** Only `vite.config.ts` / `vitest.integration.config.ts` match a name pattern. No CI workflow. |
| `vite.config.ts` | `base: "/app/"`; `GEPER_API_URL` (default `http://localhost:8000`) is read **only** by the dev/preview proxy; proxied prefixes `/auth /clinic /admin /portal /lab /review /exceptions`; `changeOrigin: false` (Host preserved). |
| `dist/` (production bundle) | Static files only (`index.html`, one JS, one CSS under `/app/assets/`). **No API URL, no host name, no environment variable** is embedded (`npm run verify:dist` enforces this): the app calls same-origin relative paths. |
| `README.md` "Same-origin requirement" / "Deploying" | The only deployment text: one TLS-terminating reverse proxy that serves `dist/` at `/app/` with SPA fallback and forwards the API prefixes **preserving `Host`**. Product-neutral. |
| Backend `docs/DEPLOYMENT_SECURITY_HEADERS.md`, `docs/CLINICAL_DEPLOYMENT.md` ("HTTPS and reverse proxy", l.894 ff.), `docs/review/HOSPITAL_PROXY_AND_SSO_DEPLOYMENT_CHECKLIST.md`, `docs/review/APPROVAL_TRACKER.md` (I-04), `docs/review/external_packages/HOSPITAL_DBA_STAGING_PACKAGE.md` | Speak of **"the hospital's reverse proxy"** (technology unspecified). nginx 1.24/1.27 appear only as *stand-ins on a scratch host*: "**no hospital reverse proxy, identity provider or network has been seen, configured or tested**". Hospital verification is tracked as **pending** (I-04). |
| Backend `docker-compose.clinical.yml`, `.env.clinical.example` | API container on plain HTTP, published on **`127.0.0.1:${CLINICAL_API_PORT:-8000}` only**; database not published; healthcheck `GET /readyz`; env `FORWARDED_ALLOW_IPS` (default `127.0.0.1`) and `CLINICAL_TRUSTED_PROXIES` (default empty = trust nobody). **`CLINICAL_ALLOWED_ORIGINS` is not passed through by this compose file** for the tenant API (it is for the platform service), so on a compose deployment the proxy **must preserve `Host`** (with port), or the compose file must be extended by the backend owners. |
| Backend `clinical/origin_guard.py` | State-changing requests: `Origin` must equal the request's `Host` (or an entry of `CLINICAL_ALLOWED_ORIGINS`); `Sec-Fetch-Site` other than same-origin/none is refused; `X-Forwarded-Host` is deliberately **not** trusted. Implemented as a dependency, not middleware (AUTH-11). |
| Backend `clinical/auth_endpoints.py`, `portal_endpoints.py` | Patient cookie `clinical_patient_session`: `HttpOnly; Secure; SameSite=Strict; Path=/portal`, no `Domain`, no `Max-Age` (session cookie; server-side absolute expiry 24 h). Staff cookie `clinical_session`, `Path=/`. *(The `origin_guard` docstring says the cookie is `__Host-`-prefixed; the code sets no prefix — and a `Path=/portal` cookie cannot carry `__Host-`. The code is taken as authoritative; flagged for the backend owners.)* |
| Backend security-header policy (AUTH-11, founder decision) | The API sets **no** `X-Content-Type-Options`, `Strict-Transport-Security`, `X-Frame-Options` or CORS header, and **adds no middleware** to do so; `Cache-Control: no-store` is set by the application only on a few secret-bearing routes (activation, invitations, platform, report downloads) — **not on `/portal/me*`**. All of it is specified to be added **at the TLS-terminating proxy**. |
| Backend `scripts/staging_smoke_checks.py` | Read-only staging smoke test of the API (`/healthz`, `/readyz`, four headers, `/auth/me` 401, docs off, https). It does **not** cover the patient routes, the SPA or cookies — the new `scripts/check-proxy-headers.mjs` does. |

## 2. The request path — determined vs unknown

```
Patient browser ──HTTPS──▶ [ ? TLS-terminating proxy / CDN ? ] ──▶ static SPA  (/app/*)           who serves the files: UNKNOWN
                                                              └──▶ GEPER API   (/portal/*, …)    plain HTTP, 127.0.0.1:8000, uvicorn/FastAPI ──▶ PostgreSQL (not published)
```

| Hop / duty | Component | Status |
|---|---|---|
| TLS termination, certificate, HTTP→HTTPS redirect, HSTS | "the hospital's reverse proxy" | **Technology UNKNOWN.** Backend: "TLS terminates at the proxy"; the API speaks plain HTTP. |
| CDN / edge in front of that proxy (e.g. Cloudflare) | none found | **UNKNOWN whether one exists.** If one does, it is an extra hop with its own requirements (see PROXY_SECURITY, option C). |
| Serving `dist/` at `/app/` with SPA fallback | not specified (the proxy itself, a static host, an object store/CDN?) | **UNKNOWN.** The only constraint (README, `vite.config.ts` comments): it must be **the same origin** as the API. |
| Routing `/auth /clinic /admin /portal /lab /review /exceptions` to the API | the same proxy | Required by the application; product unknown. |
| Security headers, `Cache-Control: no-store` on patient data | the proxy (founder decision AUTH-11) | **Required, currently unimplemented anywhere in the repositories**; observed absent on the dev backend and dev server. Reference config prepared (below). |
| `Host` preservation (Origin/CSRF check) | the proxy | Required; a rewriting proxy makes every browser write a 403 `forbidden_origin`. |
| Client address (`X-Forwarded-For`) | the proxy overwrites; the API believes it only from `CLINICAL_TRUSTED_PROXIES` (+ uvicorn `FORWARDED_ALLOW_IPS`) | Values depend on the proxy's address — **UNKNOWN**. |
| Session, cookies, Origin/CSRF, authorisation, isolation | the GEPER API | Implemented and tested (see TESTING). |
| API reachable only through the proxy | network/firewall of the deployment | **UNKNOWN / not testable from the repository.** |
| Staging hostname, DNS, certificate authority, WAF, log pipeline | not in any repository | **UNKNOWN.** |

## 3. Explicit list of unknowns (each needs an owner decision or a fact from the deployer)
1. Which reverse proxy / CDN / hosting product will front the portal in staging and production.
2. Where the static `dist/` is served from.
3. The staging host name and whether it shares a parent domain with anything else (matters for HSTS `includeSubDomains`).
4. Whether any CDN/edge sits in front of the proxy, and if so which one (affects caching rules and client-address handling).
5. The proxy's address(es), for `CLINICAL_TRUSTED_PROXIES` / `FORWARDED_ALLOW_IPS`.
6. Whether the staging API runs from `docker-compose.clinical.yml` (then `CLINICAL_ALLOWED_ORIGINS` is not available — keep `Host` preserved) or otherwise.
7. Log retention/redaction policy for proxy access logs (paths contain report and test identifiers).
8. Whether the front door `/` should redirect to `/app/portal/login`, `/app/login`, or stay 404 (the reference config returns 404).

## 4. What was prepared (templates, not deployments)
| File | What it is |
|---|---|
| `deploy/proxy/nginx/geper-patient-portal.conf.template` + `geper-headers-{api,app}.conf.template` | **Option A — nginx** (the product the backend docs verified against). |
| `deploy/proxy/caddy/Caddyfile.template` | **Option B — Caddy**, an alternative with equivalent behaviour. |
| `scripts/proxy-standin/{nginx,caddy}-standin.sh` | Render a template and run a private proxy on localhost with a self-signed certificate in front of the **local dev** backend and `dist/` — a test harness only. |
| `scripts/check-proxy-headers.mjs` | Observes the real HTTP responses of any deployed URL (see PROXY_SECURITY §7). |
| `docs/PATIENT_PORTAL_PROXY_SECURITY.md`, `…_STAGING_CHECKLIST.md`, `…_GO_LIVE_READINESS.md` | requirements, verification matrix, human steps, blockers. |

Evidence level of the templates: syntactically valid and behaviourally tested on **local stand-ins** (nginx 1.24.0, Caddy 2.6.2, self-signed certificate, `localhost`, dev backend). **Not** validated on the hospital's proxy, on a real certificate, behind a CDN, over the public internet or on a staging host.
