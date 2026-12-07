// Measures the portal on a production build (`vite preview`) against the real backend: bytes, requests per page, timings
// (unthrottled and with a slow-mobile profile: 4x CPU, ~1.6 Mbit/s, 150 ms RTT). Chromium only (uses CDP).
import { createRequire } from "node:module"; import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url); const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? "playwright");
const UI = process.env.UI ?? "http://127.0.0.1:4173", DEV = process.env.GEPER_DEV_DIR ?? "/home/user/geper-dev";
const a = JSON.parse(readFileSync(`${DEV}/seed.json`)).portal[0], fx = JSON.parse(readFileSync(`${DEV}/seed_portal.json`));
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
let reqs = [], bytes = 0, jsBytes = 0;
cdp.on?.("Network.loadingFinished", () => {}); await cdp.send("Network.enable");
cdp.on("Network.responseReceived", () => {}); const sizes = new Map();
cdp.on("Network.loadingFinished", (e) => { sizes.set(e.requestId, e.encodedDataLength); });
const types = new Map(); cdp.on("Network.responseReceived", (e) => types.set(e.requestId, { type: e.type, url: e.response.url }));
p.on("request", (r) => { const u = new URL(r.url()); if (/^\/(portal|auth)/.test(u.pathname)) reqs.push(`${r.method()} ${u.pathname.replace(/[0-9a-f-]{36}/, ":id")}`); });
const settle = () => p.waitForLoadState("networkidle");
const totals = () => { let t = 0, js = 0, css = 0, api = 0; for (const [id, n] of sizes) { const m = types.get(id); if (!m) continue; t += n; if (m.type === "Script") js += n; else if (m.type === "Stylesheet") css += n; else if (/\/(portal|auth)\//.test(m.url)) api += n; } return { total: t, js, css, api }; };
const login = async () => { await p.goto(`${UI}/app/portal/login`); await settle(); await p.fill("#org", a.org_id); await p.fill("#pemail", a.email); await p.fill("#ppw", a.password); await p.click("button[type=submit]"); await p.waitForURL(/dashboard/); await settle(); };
await login();
const profiles = { unthrottled: null, "slow mobile": { cpu: 4, net: { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 } } };
for (const [name, prof] of Object.entries(profiles)) {
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: prof?.cpu ?? 1 });
  await cdp.send("Network.emulateNetworkConditions", prof?.net ?? { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  for (const [path, ready] of [["dashboard", "Total tests"], ["tests", "My tests"], [`reports/${fx.reports.A_amendment}`, "Report history"], ["timeline", "All events"]]) {
    sizes.clear(); types.clear(); reqs = [];
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    const t0 = Date.now(); await p.goto(`${UI}/app/portal/${path}`); await p.getByText(ready).first().waitFor({ timeout: 60000 }); const t = Date.now() - t0;
    await settle(); const tot = totals();
    const nav = await p.evaluate(() => { const n = performance.getEntriesByType("navigation")[0]; const fcp = performance.getEntriesByName("first-contentful-paint")[0]; return { dcl: Math.round(n.domContentLoadedEventEnd), fcp: Math.round(fcp?.startTime ?? 0) }; });
    console.log(`${name.padEnd(12)} cold ${path.replace(/[0-9a-f-]{36}/, ":id").padEnd(16)} content-ready ${String(t).padStart(5)} ms | FCP ${nav.fcp} ms | JS ${(tot.js / 1024).toFixed(0)} kB, CSS ${(tot.css / 1024).toFixed(1)} kB, API ${(tot.api / 1024).toFixed(1)} kB | ${reqs.length} API calls: ${reqs.join(", ")}`);
  }
}
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }); await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
// in-app navigation cost (no reload): API calls per click
await p.goto(`${UI}/app/portal/dashboard`); await settle();
for (const label of ["My tests", "My reports", "History", "My details", "Privacy", "Settings", "Home"]) { reqs = []; await p.getByRole("link", { name: label, exact: true }).first().click(); await settle(); console.log(`SPA click ${label.padEnd(11)} -> ${reqs.length} API calls ${reqs.join(", ")}`); }
await p.getByRole("button", { name: "Sign out" }).click(); await b.close();
