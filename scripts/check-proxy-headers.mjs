#!/usr/bin/env node
// Observes the REAL HTTP responses of a deployed GEPER patient portal (proxy + frontend + API) and checks security headers, cookies,
// caching, redirects and session invalidation. A header counts as verified ONLY if it was seen in a response; nothing is read from
// configuration files. Read-only apart from one patient sign-in/sign-out with a SYNTHETIC test account.
//
//   PORTAL_ORG_ID=… PORTAL_EMAIL=… PORTAL_PASSWORD=… \
//   node scripts/check-proxy-headers.mjs --base https://portal-staging.example.org [--http-base http://portal-staging.example.org]
//        [--profile staging|production] [--insecure-local] [--ca-file ca.pem] [--json report.json]
//
//   --profile production  requires HSTS max-age >= 31536000 (staging: >= 300).
//   --insecure-local      accepts a self-signed certificate, ONLY for localhost / 127.0.0.1 / ::1, and labels the whole run
//                         "LOCAL STAND-IN — NOT a staging verification". Refused for any other host.
// Credentials come from the environment, are never printed or written to the report. Response bodies are never printed or stored.
// Exit code: 0 = no FAIL, 1 = at least one FAIL, 2 = usage / unreachable.
import https from "node:https"; import http from "node:http"; import { readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2); const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1]?.startsWith("--") || args[i + 1] === undefined ? true : args[i + 1]) : d; };
const BASE = String(opt("--base", "")).replace(/\/$/, ""), HTTP_BASE = opt("--http-base", ""), PROFILE = opt("--profile", "staging"), INSECURE = args.includes("--insecure-local"), JSON_OUT = opt("--json", ""), CA = opt("--ca-file", "");
if (!/^https?:\/\//.test(BASE)) { console.error("usage: --base https://host [--http-base …] [--profile staging|production] [--insecure-local] [--ca-file f] [--json out]"); process.exit(2); }
const U = new URL(BASE), LOCAL = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(U.hostname);
if (INSECURE && !LOCAL) { console.error("--insecure-local is only allowed for localhost / 127.0.0.1 / ::1"); process.exit(2); }
const MIN_HSTS = PROFILE === "production" ? 31536000 : 300;
const CREDS = { org_id: process.env.PORTAL_ORG_ID, email: process.env.PORTAL_EMAIL, password: process.env.PORTAL_PASSWORD };
const HAVE_CREDS = !!(CREDS.org_id && CREDS.email && CREDS.password);
const agent = new https.Agent({ rejectUnauthorized: !INSECURE, ca: CA ? readFileSync(String(CA)) : undefined, keepAlive: false });
const out = []; const rec = (level, name, detail = "") => { out.push({ level, name, detail }); console.log(`${level.padEnd(4)} ${name}${detail ? "  — " + detail : ""}`); };
const pass = (n, d) => rec("PASS", n, d), fail = (n, d) => rec("FAIL", n, d), warn = (n, d) => rec("WARN", n, d), skip = (n, d) => rec("SKIP", n, d);
const check = (ok, name, detail, level = "FAIL") => ok ? pass(name) : rec(level, name, detail);

function request(method, url, { headers = {}, body, partial = false } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url); const mod = u.protocol === "https:" ? https : http;
    const req = mod.request(u, { method, headers, agent: u.protocol === "https:" ? agent : undefined, timeout: 20000 }, (res) => {
      const chunks = []; res.on("data", (c) => chunks.push(c)); res.on("end", () => {
        const counts = {}; for (let i = 0; i < res.rawHeaders.length; i += 2) { const k = res.rawHeaders[i].toLowerCase(); counts[k] = (counts[k] ?? 0) + 1; }
        resolve({ status: res.statusCode, headers: res.headers, counts, body: Buffer.concat(chunks), tls: res.socket?.getProtocol?.(), cert: res.socket?.getPeerCertificate?.() });
      });
      if (partial) res.on("end", () => req.destroy());
    });
    req.on("timeout", () => req.destroy(new Error("timeout"))); req.on("error", reject);
    // partial: the declared Content-Length is large but only a little is sent; a proxy must answer from the header alone (413).
    req.on("error", (e) => { if (!partial) reject(e); });
    if (body !== undefined) req.write(body); if (!partial) req.end();
  });
}
const get = (path, h) => request("GET", BASE + path, { headers: { Accept: "*/*", ...h } });
const post = (path, json, h = {}) => { const b = json === undefined ? undefined : Buffer.isBuffer(json) ? json : JSON.stringify(json); return request("POST", BASE + path, { headers: { "Content-Type": "application/json", "Content-Length": b ? Buffer.byteLength(b) : 0, ...h }, body: b }); };
const cookieOf = (r) => (r.headers["set-cookie"] ?? []).find((c) => c.startsWith("clinical_patient_session="));

/** Security headers every answer must carry. kind: "api" (patient/API data: never cached) | "app" (static frontend). */
function headerChecks(label, r, kind) {
  const h = r.headers, c = r.counts, once = (n) => (c[n] ?? 0) === 1;
  if (kind === "api") { const cc = h["cache-control"] ?? ""; check(/(^|,\s*)no-store(\s*,|$)/i.test(cc) && once("cache-control"), `${label}: Cache-Control no-store (single value)`, `saw "${cc || "(none)"}" ×${c["cache-control"] ?? 0}`); }
  check(h["x-content-type-options"]?.toLowerCase() === "nosniff" && once("x-content-type-options"), `${label}: X-Content-Type-Options nosniff`, `saw "${h["x-content-type-options"] ?? "(none)"}"`);
  const hs = /max-age=(\d+)/i.exec(h["strict-transport-security"] ?? ""); check(!!hs && Number(hs[1]) >= MIN_HSTS && once("strict-transport-security"), `${label}: Strict-Transport-Security max-age ≥ ${MIN_HSTS}`, `saw "${h["strict-transport-security"] ?? "(none)"}"`);
  const csp = h["content-security-policy"] ?? ""; const fa = /frame-ancestors\s+'none'/i.test(csp);
  check((h["x-frame-options"] ?? "").toUpperCase() === "DENY" || fa, `${label}: frame protection (X-Frame-Options DENY or CSP frame-ancestors 'none')`, `X-Frame-Options="${h["x-frame-options"] ?? ""}"`);
  check(fa, `${label}: CSP frame-ancestors 'none'`, `CSP="${csp.slice(0, 80)}"`, kind === "api" ? "WARN" : "FAIL");
  check(!!h["referrer-policy"], `${label}: Referrer-Policy present`, "(none)", "WARN");
  check(!!h["permissions-policy"], `${label}: Permissions-Policy present`, "(none)", "WARN");
  check(h["access-control-allow-origin"] === undefined, `${label}: no CORS (Access-Control-Allow-Origin absent)`, `saw "${h["access-control-allow-origin"]}"`);
  check(h["x-powered-by"] === undefined && !/\d+\.\d+/.test(h["server"] ?? ""), `${label}: no technology/version disclosure (X-Powered-By, Server version)`, `Server="${h["server"] ?? ""}" X-Powered-By="${h["x-powered-by"] ?? ""}"`, "WARN");
}
const cookieChecks = (label, setCookie) => {
  const a = setCookie.split(";").map((s) => s.trim()); const has = (x) => a.some((p) => p.toLowerCase() === x.toLowerCase());
  check(has("HttpOnly"), `${label}: cookie HttpOnly`); check(has("Secure"), `${label}: cookie Secure`); check(has("SameSite=Strict"), `${label}: cookie SameSite=Strict`);
  check(has("Path=/portal"), `${label}: cookie Path=/portal`, a.find((p) => /^path=/i.test(p)));
  check(!a.some((p) => /^domain=/i.test(p)), `${label}: cookie is host-only (no Domain)`); check(!a.some((p) => /^(max-age|expires)=/i.test(p)), `${label}: cookie is a session cookie (no Max-Age/Expires)`, "persistent cookie", "WARN");
  console.log(`     cookie attributes seen: ${a.slice(1).join("; ")}   (value not shown)`);
};

console.log(`\nTarget: ${BASE}   profile: ${PROFILE}   ${INSECURE ? "*** LOCAL STAND-IN — self-signed certificate accepted — this is NOT a staging verification ***" : ""}\n`);
try {
  // ── transport ──
  check(U.protocol === "https:", "transport: the portal URL is https");
  const first = await get("/app/portal/login");
  if (U.protocol === "https:") {
    check(["TLSv1.2", "TLSv1.3"].includes(first.tls), "TLS: protocol is TLS 1.2 or 1.3", `saw ${first.tls}`);
    if (INSECURE) warn("TLS: certificate NOT verified (self-signed accepted for local stand-in)"); else pass("TLS: certificate chain and host name verified by Node (valid, trusted)");
    const exp = first.cert?.valid_to ? new Date(first.cert.valid_to) : null; if (exp) check(exp.getTime() - Date.now() > 14 * 864e5, "TLS: certificate valid for more than 14 more days", `expires ${first.cert.valid_to}`, "WARN");
  }
  if (HTTP_BASE && HTTP_BASE !== true) { const r = await request("GET", String(HTTP_BASE).replace(/\/$/, "") + "/app/portal/login"); check([301, 302, 307, 308].includes(r.status) && /^https:\/\//i.test(r.headers.location ?? ""), "HTTP → HTTPS: plain HTTP only redirects", `status ${r.status} location ${r.headers.location ?? "(none)"}`); check(!r.body.length || r.body.length < 400, "HTTP: redirect body carries no application content", `${r.body.length} bytes`); }
  else skip("HTTP → HTTPS redirect", "no --http-base given");

  // ── static frontend ──
  headerChecks("static /app/portal/login (SPA shell)", first, "app");
  check(first.status === 200 && /text\/html/.test(first.headers["content-type"] ?? ""), "static: SPA shell served for a client-side route", `status ${first.status}`);
  const cc = first.headers["cache-control"] ?? ""; check(/no-cache|no-store|max-age=0/i.test(cc), "static: SPA shell is revalidated (not cached for long)", `saw "${cc}"`);
  const csp = first.headers["content-security-policy"] ?? "";
  check(/default-src\s+'self'/i.test(csp) && /script-src\s+'self'/i.test(csp), "static CSP: default-src and script-src are 'self'", csp.slice(0, 100));
  check(!/unsafe-eval/i.test(csp) && !/script-src[^;]*unsafe-inline/i.test(csp) && !/(^|[\s;])\*(\s|;|$)/.test(csp) && !/https?:\/\/\*/.test(csp), "static CSP: no unsafe-eval, no script unsafe-inline, no wildcard", csp.slice(0, 100));
  const html = first.body.toString("utf8"); const js = /src="(\/app\/assets\/[^"]+\.js)"/.exec(html)?.[1], css = /href="(\/app\/assets\/[^"]+\.css)"/.exec(html)?.[1];
  for (const [label, p, ct] of [["JS asset", js, /javascript/], ["CSS asset", css, /text\/css/]]) {
    if (!p) { fail(`static ${label}: referenced by index.html`, "not found in the HTML"); continue; }
    const r = await get(p); headerChecks(`static ${label}`, r, "app");
    const a = r.headers["cache-control"] ?? ""; const age = Number(/max-age=(\d+)/i.exec(a)?.[1] ?? 0);
    check(r.status === 200 && ct.test(r.headers["content-type"] ?? ""), `static ${label}: 200 with the right content type`, `status ${r.status} ${r.headers["content-type"] ?? ""}`);
    check(age >= 86400 && /immutable|public/.test(a) && !/no-store/i.test(a), `static ${label}: long-lived cache (hashed file; not needlessly no-store)`, `saw "${a}"`, "WARN");
  }
  const miss = await get("/app/assets/does-not-exist.js"); check(miss.status === 404 && !/id="root"/.test(miss.body.toString("utf8")), "static: a missing asset is a real 404 (the SPA shell is not returned in its place)", `status ${miss.status}`);
  headerChecks("proxy-generated 404 (/no/such/route)", await get("/no/such/route"), "api");
  for (const p of ["/docs", "/openapi.json", "/redoc"]) { const r = await get(p); check(r.status === 404, `API docs not exposed: ${p}`, `status ${r.status}`); }
  const big = await request("POST", BASE + "/portal/login", { headers: { "Content-Type": "application/json", "Content-Length": String(5 * 1024 * 1024) }, body: Buffer.alloc(1024, 120), partial: true }); check(big.status === 413, "oversized request body: refused by the proxy (413)", `status ${big.status}`); headerChecks("proxy-generated 413", big, "api");
  const pre = await request("OPTIONS", BASE + "/portal/me", { headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "GET" } });
  check(pre.headers["access-control-allow-origin"] === undefined && pre.headers["access-control-allow-credentials"] === undefined, "CORS: a cross-origin preflight is not granted", `ACAO="${pre.headers["access-control-allow-origin"] ?? ""}"`);

  // ── patient API, unauthenticated ──
  const anon = await get("/portal/me"); check(anon.status === 401, "/portal/me without a session → 401", `status ${anon.status}`); headerChecks("/portal/me (no session)", anon, "api");
  if (!HAVE_CREDS) { skip("authenticated checks (login, me, tests, reports, report, trends, logout, Origin)", "PORTAL_ORG_ID / PORTAL_EMAIL / PORTAL_PASSWORD not set"); }
  else {
    const ORIGIN = U.origin;
    const bad = await post("/portal/login", { ...CREDS, password: CREDS.password + "-wrong" }, { Origin: ORIGIN });
    check(bad.status === 401, "/portal/login wrong password → 401 (generic)", `status ${bad.status}`); check(!cookieOf(bad), "/portal/login failure sets no session cookie"); headerChecks("/portal/login (failure)", bad, "api");
    const login = await post("/portal/login", CREDS, { Origin: ORIGIN });
    check(login.status === 204 || login.status === 200, "/portal/login with the synthetic account succeeds", `status ${login.status}`);
    const sc = cookieOf(login); check(!!sc, "/portal/login sets the patient session cookie"); headerChecks("/portal/login (success)", login, "api");
    if (!sc) throw new Error("no session cookie; cannot continue the authenticated checks");
    cookieChecks("/portal/login", sc); const cookie = sc.split(";")[0];
    const auth = (extra = {}) => ({ Cookie: cookie, ...extra });
    for (const p of ["/portal/me", "/portal/me/tests", "/portal/me/reports", "/portal/me/trends"]) { const r = await get(p, auth()); check(r.status === 200, `${p} → 200 with a session`, `status ${r.status}`); headerChecks(p, r, "api"); check(!r.headers["set-cookie"], `${p}: does not re-issue or alter the cookie`, "", "WARN"); }
    const list = JSON.parse((await get("/portal/me/reports", auth())).body.toString("utf8") || "[]");
    const rid = list.find((x) => x.report_id && x.status !== "withdrawn")?.report_id ?? list[0]?.report_id;
    if (rid) { const r = await get(`/portal/me/reports/${rid}`, auth()); check([200, 410].includes(r.status), "/portal/me/reports/{id} → 200 (or 410 withdrawn)", `status ${r.status}`); headerChecks("/portal/me/reports/{id}", r, "api"); }
    else skip("/portal/me/reports/{id}", "this synthetic account has no released report");
    const inv = await get("/portal/me/reports/not-a-valid-id", auth()); check(inv.status >= 400 && inv.status < 500, "invalid report id → 4xx (never 5xx)", `status ${inv.status}`); headerChecks("/portal/me/reports/{invalid id}", inv, "api");
    const cors = await get("/portal/me/tests", auth({ Origin: "https://evil.example" })); check(cors.headers["access-control-allow-origin"] === undefined, "a foreign Origin on a GET is not granted CORS", `ACAO="${cors.headers["access-control-allow-origin"] ?? ""}"`);
    // Origin / CSRF protection must survive the proxy (Host preserved, Origin compared by the API)
    const foreign = await post("/portal/logout", undefined, auth({ Origin: "https://evil.example" })); check(foreign.status === 403, "foreign Origin on a state-changing request → 403 (Origin protection intact through the proxy)", `status ${foreign.status}`); headerChecks("/portal/logout (foreign Origin refusal)", foreign, "api");
    check((await get("/portal/me", auth())).status === 200, "…and the refused request did not end the session");
    const out1 = await post("/portal/logout", undefined, auth({ Origin: ORIGIN })); check(out1.status === 204 || out1.status === 200, "/portal/logout with the page's own Origin succeeds", `status ${out1.status}`); headerChecks("/portal/logout", out1, "api");
    const after = await get("/portal/me", auth()); check(after.status === 401, "after logout the OLD cookie no longer works (session invalidated server-side)", `status ${after.status}`);
  }
  skip("client-address attribution (X-Forwarded-For overwrite / CLINICAL_TRUSTED_PROXIES)", "needs a read-only audit_log query by the DBA — see the staging checklist");
  skip("API reachable only through the proxy (direct connection must fail from another host)", "network test from a second host — see the staging checklist");
  skip("unknown Host header refused", "needs `curl --resolve`/a second DNS name — see the staging checklist");
} catch (e) { console.error(`\nERROR: ${e.message}`); if (!out.length) process.exit(2); fail("run aborted", e.message); }
const n = (l) => out.filter((o) => o.level === l).length;
console.log(`\n${n("PASS")} PASS, ${n("FAIL")} FAIL, ${n("WARN")} WARN, ${n("SKIP")} SKIP   (profile ${PROFILE}; observed over HTTP responses only${INSECURE ? "; LOCAL STAND-IN, certificate not verified" : ""})`);
if (JSON_OUT && JSON_OUT !== true) writeFileSync(String(JSON_OUT), JSON.stringify({ target: BASE, profile: PROFILE, localStandIn: INSECURE, when: new Date().toISOString(), results: out }, null, 1));
process.exit(n("FAIL") ? 1 : 0);
