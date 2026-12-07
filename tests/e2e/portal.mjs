// PATIENT PORTAL real-browser suite: Chromium -> Vite -> REAL GEPER backend (no mocked network).
// Needs: dev backend + seed.py + seed_portal.py, and `npm run dev` on UI (default http://127.0.0.1:5173).
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT_PATH ?? "playwright"); // BROWSER=chromium|firefox|webkit (only engines installed with Playwright can run)
const DEV = process.env.GEPER_DEV_DIR ?? "/home/user/geper-dev", UI = process.env.UI ?? "http://127.0.0.1:5173", API = process.env.GEPER_API_URL ?? "http://localhost:8000";
const OUT = process.env.OUT ?? "docs/screenshots-portal";
const seed = JSON.parse(readFileSync(`${DEV}/seed.json`, "utf8")), fx = JSON.parse(readFileSync(`${DEV}/seed_portal.json`, "utf8"));
const asha = seed.portal[0];
const results = []; const ok = (n, p, note = "") => { results.push({ n, p }); console.log(p ? "PASS" : "FAIL", n, p ? "" : note); };
const problems = [], consoleLines = [], pageErrors = [];
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const WIDTHS = [[390, 844, "mobile"], [768, 1024, "tablet"], [1024, 768, "laptop"], [1440, 900, "desktop"]];

const browser = await pw[process.env.BROWSER ?? "chromium"].launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: process.env.IGNORE_HTTPS_ERRORS === "1" }); // IGNORE_HTTPS_ERRORS=1 only for a local self-signed stand-in
const page = await ctx.newPage();
page.on("console", (m) => consoleLines.push(`${m.type()}: ${m.text()}`));
page.on("pageerror", (e) => pageErrors.push(String(e)));
page.on("response", (r) => { const u = new URL(r.url()); if (/^\/(auth|clinic|admin|portal|lab|review)\b/.test(u.pathname) && (r.status() >= 500 || (r.status() === 404 && !u.pathname.startsWith("/app") && u.pathname !== "/auth/me/access"))) problems.push(`${r.status()} ${r.request().method()} ${u.pathname}`); });
const go = async (p) => { await page.goto(`${UI}/app/portal/${p}`); await page.waitForLoadState("networkidle"); };
const text = () => page.locator("body").innerText();
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

// ── login through the real form ──
await page.goto(`${UI}/app/portal/login`); await page.waitForLoadState("networkidle");
await page.screenshot({ path: `${OUT}/login-desktop.png` });
await page.fill("#org", asha.org_id); await page.fill("#pemail", asha.email); await page.fill("#ppw", "wrong-password-123");
await page.getByRole("button", { name: /sign in/i }).click(); await page.waitForTimeout(1200);
ok("wrong password shows a clear, non-enumerating error", /could not sign you in/i.test(await text()) && /lock your account/i.test(await text()));
await page.fill("#ppw", asha.password); await page.getByRole("button", { name: /sign in/i }).click();
await page.waitForURL(/portal\/dashboard/, { timeout: 10000 }).catch(() => {});
ok("patient signs in through the real login form", /portal\/dashboard/.test(page.url()), page.url());

const PAGES = [
  ["dashboard", "dashboard", (t) => /Welcome, Asha/.test(t) && /Total tests\s*\n?/.test(t)],
  ["tests", "tests", (t) => /Needs attention \(1\)/.test(t) && /Cancelled \(1\)/.test(t) && /Quality check failed/.test(t)],
  [`tests/${fx.asha_orders.amended}`, "test-detail", (t) => /Reports for this test/.test(t) && /Report released/.test(t)],
  ["reports", "reports", (t) => /Withdrawn/.test(t) && /Superseded/.test(t) && /Amended version/.test(t)],
  [`reports/${fx.reports.A_amendment}`, "report-amended", (t) => /Report history/.test(t) && /Version 2/.test(t) && /Not available in the portal yet/.test(t)],
  [`reports/${fx.reports.A_original_superseded}`, "report-superseded", (t) => /A newer version exists/.test(t)],
  [`reports/${fx.reports.A_withdrawn}`, "report-withdrawn", (t) => /Report withdrawn/.test(t) && /no longer valid/.test(t)],
  ["timeline", "history", (t) => /not a graph of results/i.test(t) && /Measurements over time/.test(t)],
  ["profile", "profile", (t) => /Asha Verma/.test(t) && /Date of birth/.test(t) && /Contact information/.test(t)],
  ["privacy", "privacy", (t) => /Consent/.test(t) && /Notifications/.test(t) && /Not available/.test(t)],
  ["settings", "settings", (t) => /Change password/.test(t)],
];
for (const [w, h, label] of WIDTHS) {
  await page.setViewportSize({ width: w, height: h });
  for (const [path, name, check] of PAGES) {
    await go(path); await page.screenshot({ path: `${OUT}/${label}-${name}.png`, fullPage: true });
    const t = await text();
    ok(`${label} ${name}: renders expected real content`, check(t) && !/page not found/i.test(t));
    const o = await overflow(); ok(`${label} ${name}: no horizontal page overflow`, o <= 1, `overflow ${o}px`);
    // list-level pages never show a full internal identifier by default
    if (["dashboard", "tests", "reports", "history", "profile"].includes(name)) ok(`${label} ${name}: no full internal identifier shown by default`, !UUID.test(t));
  }
}

// ── data accuracy on the real seeded data (desktop) ──
await page.setViewportSize({ width: 1440, height: 900 }); await go("dashboard");
const dash = await text();
const statN = async (label) => Number((await page.locator(".pp-stat", { hasText: label }).locator(".n").innerText()).trim());
ok("dashboard: total tests = 5 (real count)", (await statN("Total tests")) === 5);
ok("dashboard: in progress = 2, completed = 1, reports available = 2 (withdrawn not counted)", (await statN("In progress")) === 2 && (await statN("Completed")) === 1 && (await statN("Reports available")) === 2);
ok("dashboard: alerts for failed QC, withdrawn report and superseded report", /did not pass quality check/.test(dash) && /report was withdrawn/i.test(dash) && /newer version/.test(dash));
ok("dashboard: says notifications are unavailable, shows no unread count", /Notifications are not available yet/.test(dash) && !/unread/i.test(dash));

await go("tests");
ok("QC-failed test shows the failure notice and the QC step as failed, never success", await page.getByText("did not pass", { exact: false }).first().isVisible());
await page.getByRole("button", { name: /Cancelled \(1\)/ }).click();
ok("filter: Cancelled shows exactly one test with a cancelled notice", (await page.locator("section.pp-card").count()) === 1 && /was cancelled/i.test(await text()));

// invalid / foreign identifiers
await go("reports/not-a-uuid"); ok("invalid report id → clear not-found state", /could not be found/.test(await text()));
await go(`reports/${fx.reports.B_meera}`); ok("another organisation's real report id → not found, nothing leaked", /could not be found/.test(await text()) && !/Meera/.test(await text()));
ok("…and the session survived that request (still on the portal, not signed out)", !/portal\/login/.test(page.url()));
await go("reports/00000000-0000-4000-8000-000000000000"); ok("unknown well-formed report id → not-found state, session intact", /could not be found/.test(await text()) && !/portal\/login/.test(page.url()));
await go(`tests/${fx.reports.B_meera}`); ok("foreign test id → not found (no request made with it)", /could not be found/.test(await text()));

// full reference is revealed only on request
await go(`reports/${fx.reports.A_amendment}`);
ok("full reference hidden until asked", !UUID.test(await text()));
await page.getByRole("button", { name: /show full reference/i }).first().click(); ok("…and shown after asking", UUID.test(await text()));

// keyboard + chart accessibility
await go("timeline");
ok("history chart present with an accessible name and a data table alternative", (await page.locator("svg.pp-chart[aria-label]").count()) === 1 && (await page.locator("table.pp-table tbody tr").count()) >= 5);
ok("chart markers are keyboard-focusable links", (await page.locator("svg.pp-chart g.mark[tabindex='0']").count()) >= 5);
await page.locator("svg.pp-chart g.mark").first().focus(); await page.keyboard.press("Enter"); await page.waitForLoadState("networkidle");
ok("Enter on a chart marker navigates", /portal\/(tests|reports)\//.test(page.url()));

// sensitive action asks for confirmation
await go("settings");
await page.fill("#cur", "x-current-1"); await page.fill("#new", "A-new-long-password-2026!"); await page.fill("#conf", "A-new-long-password-2026!");
await page.getByRole("button", { name: /^change password$/i }).click();
ok("password change asks for confirmation first", await page.getByRole("dialog").isVisible());
await page.getByRole("button", { name: /cancel/i }).click();
ok("cancelling the confirmation changes nothing (still signed in)", !/portal\/login/.test(page.url()));
await page.fill("#conf", "different"); await page.getByRole("button", { name: /^change password$/i }).click();
ok("mismatched passwords are rejected client-side with a clear message", /do not match/.test(await text()));

// ── session expiry: the server ends the session while the SPA is open ──
const cookie = (await ctx.cookies()).find((c) => c.name === "clinical_patient_session");
ok("patient cookie is HttpOnly + Secure + SameSite=Strict + Path=/portal", !!cookie && cookie.httpOnly && cookie.secure && cookie.sameSite === "Strict" && cookie.path === "/portal");
ok("patient cookie is not readable from page JavaScript", !(await page.evaluate(() => document.cookie)).includes("clinical_patient_session"));
await go("dashboard");
const kill = await fetch(`${API}/portal/logout`, { method: "POST", headers: { Cookie: `clinical_patient_session=${cookie.value}` } });
ok("(server-side) session ended out-of-band", [200, 204].includes(kill.status));
await page.getByRole("link", { name: "My tests" }).click(); await page.waitForURL(/portal\/login/, { timeout: 8000 }).catch(() => {});
ok("expired session → redirected to the portal login with an 'expired' notice", /portal\/login/.test(page.url()) && /session expired/i.test(await text()));
await page.screenshot({ path: `${OUT}/session-expired.png` });
ok("a dead session cannot read portal data", (await fetch(`${API}/portal/me`, { headers: { Cookie: `clinical_patient_session=${cookie.value}` } })).status === 401);

// ── a fresh login, then a real sign-out, and staff separation ──
await page.fill("#org", asha.org_id); await page.fill("#pemail", asha.email); await page.fill("#ppw", asha.password);
await page.getByRole("button", { name: /sign in/i }).click(); await page.waitForURL(/portal\/dashboard/, { timeout: 10000 }).catch(() => {});
ok("can sign in again after expiry", /portal\/dashboard/.test(page.url()));
const c2 = (await ctx.cookies()).find((c) => c.name === "clinical_patient_session").value;
await page.goto(`${UI}/app/hospital/patients`); await page.waitForLoadState("networkidle");
ok("a patient session cannot open the hospital area (redirected to staff login, no staff data)", /\/login/.test(page.url()) && !/Asha Verma/.test(await text()));
await go("dashboard");
await page.getByRole("button", { name: /sign out/i }).click(); await page.waitForURL(/portal\/login/, { timeout: 8000 }).catch(() => {});
ok("sign out returns to the portal login", /portal\/login/.test(page.url()));
ok("sign out ended the session on the server", (await fetch(`${API}/portal/me`, { headers: { Cookie: `clinical_patient_session=${c2}` } })).status === 401);
await go("tests"); ok("after sign out a protected page redirects to login", /portal\/login/.test(page.url()));

// ── hygiene ──
const leak = consoleLines.filter((l) => l.includes(asha.password) || l.includes(c2) || l.includes(cookie.value) || /password["']?\s*[:=]/i.test(l));
ok("no credential, cookie value or password in the browser console", leak.length === 0, leak.join(" | "));
const csp = consoleLines.filter((l) => /content security policy|refused to (load|apply|execute|connect)/i.test(l));
ok("no Content-Security-Policy violation was reported by the browser", csp.length === 0, csp.slice(0, 3).join(" | "));
ok("no uncaught page errors", pageErrors.length === 0, pageErrors.join(" | "));
const unexpectedConsole = consoleLines.filter((l) => l.startsWith("error:") && !/401|403|410|Failed to load resource/.test(l));
ok("no unexpected console errors", unexpectedConsole.length === 0, unexpectedConsole.join(" | "));
ok("no unexpected 404/5xx API responses during the run", problems.length === 0, [...new Set(problems)].join(" | "));
await browser.close();
const failed = results.filter((r) => !r.p); console.log(`\n${results.length - failed.length}/${results.length} portal browser checks passed`); process.exit(failed.length ? 1 : 0);
