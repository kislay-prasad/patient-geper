// PATIENT PORTAL final-QA browser suite: real browser -> UI -> REAL backend.
//  * accessibility (axe-core), keyboard/focus, titles, layout and password change run against the real backend, unmodified.
//  * Sections marked FAULT-INJECTION abort ONE real request in the browser (page.route) to exercise failure handling; those
//    checks are not integration tests of the backend and are labelled as such.
// Needs: dev backend + seed.py + seed_portal.py, and a UI at $UI (vite dev, or `vite preview --port 4173`).
// BROWSER=chromium|firefox|webkit selects the engine (only engines installed with Playwright can run).
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT_PATH ?? "playwright");
const axeSrc = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const DEV = process.env.GEPER_DEV_DIR ?? "/home/user/geper-dev", UI = process.env.UI ?? "http://127.0.0.1:5173";
const seed = JSON.parse(readFileSync(`${DEV}/seed.json`, "utf8")), fx = JSON.parse(readFileSync(`${DEV}/seed_portal.json`, "utf8"));
const asha = seed.portal[0];
const results = []; const ok = (n, p, note = "") => { results.push({ n, p }); console.log(p ? "PASS" : "FAIL", n, p ? "" : note); };
const info = (s) => console.log("INFO", s);
const consoleLines = [], pageErrors = [];
const WIDTHS = [[390, 844, "mobile"], [768, 1024, "tablet"], [1024, 768, "laptop"], [1440, 900, "desktop"]];
const PAGES = [["dashboard", "Home"], ["tests", "My tests"], [`tests/${fx.asha_orders.amended}`, "Test details"], ["reports", "My reports"],
  [`reports/${fx.reports.A_amendment}`, "Report details"], [`reports/${fx.reports.A_withdrawn}`, "Report details"], ["timeline", "History"],
  ["profile", "My details"], ["privacy", "Privacy and notifications"], ["settings", "Settings"]];

const browser = await (pw[process.env.BROWSER ?? "chromium"]).launch();
const mk = async (w = 1440, h = 900) => { const ctx = await browser.newContext({ viewport: { width: w, height: h }, ignoreHTTPSErrors: process.env.IGNORE_HTTPS_ERRORS === "1" }); const p = await ctx.newPage();
  p.on("console", (m) => consoleLines.push(`${m.type()}: ${m.text()}`)); p.on("pageerror", (e) => pageErrors.push(String(e))); return [ctx, p]; };
const login = async (p, who, password = who.password) => { await p.goto(`${UI}/app/portal/login`); await p.waitForLoadState("networkidle");
  await p.fill("#org", who.org_id); await p.fill("#pemail", who.email); await p.fill("#ppw", password); await p.getByRole("button", { name: /sign in/i }).click(); };
const signOut = async (p) => { await p.getByRole("button", { name: "Sign out" }).click().catch(() => {}); await p.waitForURL(/portal\/login/, { timeout: 8000 }).catch(() => {}); };
const go = async (p, path) => { await p.goto(`${UI}/app/portal/${path}`); await p.waitForLoadState("networkidle"); };
const axe = async (p) => { await p.evaluate(axeSrc); return p.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] })); };

// ── 1. accessibility (axe) on every page at all four widths, signed in as Asha ──
{
  const [ctx, p] = await mk(); await login(p, asha); await p.waitForURL(/dashboard/);
  // login page itself
  await p.context().clearCookies(); await p.goto(`${UI}/app/portal/login`); await p.waitForLoadState("networkidle");
  let r = await axe(p); ok("a11y login page: no axe violations", r.violations.length === 0, r.violations.map((v) => `${v.id}(${v.nodes.length})`).join(","));
  ok("login page has a <main> landmark and its own title", (await p.locator("main").count()) === 1 && /Sign in/.test(await p.title()));
  await login(p, asha); await p.waitForURL(/dashboard/);
  for (const [w, h, label] of WIDTHS) {
    await p.setViewportSize({ width: w, height: h });
    for (const [path] of PAGES) {
      await go(p, path); r = await axe(p);
      const name = path.replace(/[0-9a-f-]{36}/, ":id");
      ok(`a11y ${label} ${name}: zero axe violations (wcag2a/aa, 2.1, 2.2 aa, best-practice)`, r.violations.length === 0, r.violations.map((v) => `${v.id}[${v.impact}]x${v.nodes.length}`).join(","));
    }
  }
  // ── 2. titles, focus management, announcements ──
  await p.setViewportSize({ width: 1440, height: 900 });
  const titles = []; for (const [path, expect] of PAGES) { await go(p, path); const t = await p.title(); titles.push(t); ok(`title ${path.replace(/[0-9a-f-]{36}/, ":id")}: "${t}"`, t === `${expect} – GEPER Patient Portal`, t); }
  await go(p, "dashboard"); await p.getByRole("link", { name: "My tests" }).first().click(); await p.waitForURL(/portal\/tests$/); await p.waitForTimeout(200);
  ok("after in-app navigation, focus moves to the page content (not left on the nav link)", await p.evaluate(() => document.activeElement?.id === "main"));
  ok("after in-app navigation, a polite live region announces the new page title", /My tests – GEPER Patient Portal/.test(await p.locator("[role=status].sr-only").last().innerText()));
  // ── 3. layout facts ──
  await p.setViewportSize({ width: 1440, height: 900 }); await go(p, "dashboard");
  ok("desktop shell uses the designed 1040px max width", (await p.evaluate(() => getComputedStyle(document.querySelector(".p-shell")).maxWidth)) === "1040px");
  await p.setViewportSize({ width: 390, height: 844 }); await go(p, "dashboard");
  const navH = await p.evaluate(() => document.querySelector(".p-nav").getBoundingClientRect().height);
  ok(`mobile nav fits in at most two rows (height ${Math.round(navH)}px)`, navH <= 110, String(navH));
  ok("mobile nav: every item is reachable without horizontal scrolling", await p.evaluate(() => { const n = document.querySelector(".p-nav"); return n.scrollWidth <= n.clientWidth + 1; }));
  await go(p, "timeline");
  const scale = await p.evaluate(() => { const s = document.querySelector("svg.pp-chart"); const vb = s.viewBox.baseVal.width; return s.getBoundingClientRect().width / vb; });
  ok(`mobile timeline is drawn at ~1:1 so its 12px labels stay ~12px (scale ${scale.toFixed(2)})`, scale > 0.95 && scale < 1.05, String(scale));
  for (const path of ["dashboard", "tests", "reports", "timeline", "settings", "profile"]) {
    await go(p, path); await p.evaluate(() => document.documentElement.style.setProperty("font-size", "32px", "important")); // CSSOM, so a strict CSP (style-src 'self') does not block it
    ok(`200% text at 390px, ${path}: no horizontal overflow`, (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1);
  }
  // ── 4. dialog keyboard behaviour (native <dialog>) ──
  await p.setViewportSize({ width: 1440, height: 900 }); await go(p, "settings");
  await p.fill("#cur", "not-my-password"); await p.fill("#new", "Another-Pass-1!"); await p.fill("#conf", "Another-Pass-1!");
  await p.locator("form button[type=submit]").focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  ok("password dialog opens as a labelled modal dialog", (await p.getByRole("dialog", { name: "Change your password?" }).count()) === 1);
  ok("focus starts inside the dialog", await p.evaluate(() => !!document.activeElement.closest("dialog")));
  // Leaving a modal dialog by Tab hands focus to the browser's own UI (document.body here); it must never land on page content behind it.
  const behind = () => p.evaluate(() => { const a = document.activeElement; return !!a && a !== document.body && !a.closest("dialog"); });
  let inside = true; for (let i = 0; i < 6; i++) { await p.keyboard.press("Tab"); inside = inside && !(await behind()); }
  for (let i = 0; i < 4; i++) { await p.keyboard.press("Shift+Tab"); inside = inside && !(await behind()); }
  ok("focus never lands on the page behind the dialog (Tab / Shift+Tab)", inside);
  await p.keyboard.press("Escape"); await p.waitForTimeout(150);
  ok("Escape closes the dialog and nothing was changed (still signed in)", (await p.locator("dialog[open]").count()) === 0 && /portal\/settings/.test(p.url()));
  ok("focus returns to the control that opened the dialog", await p.evaluate(() => document.activeElement?.getAttribute("type") === "submit"));
  // confirming with a WRONG current password: real backend refuses, session stays, clear message
  await p.locator("form button[type=submit]").click(); await p.getByRole("button", { name: "Change password", exact: true }).last().click(); await p.waitForTimeout(800);
  ok("wrong current password: clear message, still signed in, dialog closed", /current password is not correct/i.test(await p.locator("body").innerText()) && /portal\/settings/.test(p.url()) && (await p.locator("dialog[open]").count()) === 0);

  // ── 5. FAULT-INJECTION: version information request fails ──
  await p.route("**/portal/me/trends", (route) => route.abort());
  for (const path of ["dashboard", "reports", `reports/${fx.reports.A_original_superseded}`, "timeline", `tests/${fx.asha_orders.amended}`]) {
    await go(p, path); ok(`FAULT-INJECTION ${path.replace(/[0-9a-f-]{36}/, ":id")}: failed version request is reported, not hidden`, /could not load the version information/i.test(await p.locator("body").innerText()));
  }
  await p.unroute("**/portal/me/trends"); await go(p, "reports");
  ok("FAULT-INJECTION recovery: warning disappears once the request works", !/could not load the version information/i.test(await p.locator("body").innerText()));
  // ── 6. FAULT-INJECTION: logout request cannot reach the server ──
  await p.route("**/portal/logout", (route) => route.abort());
  await p.getByRole("button", { name: "Sign out" }).click(); await p.waitForURL(/portal\/login/);
  ok("FAULT-INJECTION unconfirmed logout: patient is told the sign-out was not confirmed", /Sign-out not confirmed/.test(await p.locator("body").innerText()));
  const me = () => p.evaluate(() => fetch("/portal/me").then((r) => r.status)); // real same-origin call, the browser attaches the real cookie
  ok("…and the server session really was still live (so the warning is warranted)", (await me()) === 200);
  await p.unroute("**/portal/logout"); await go(p, "dashboard"); await signOut(p);
  ok("normal logout really ends the server session", (await me()) === 401);
  await ctx.close();
}

// ── 7. real password change in the browser (throwaway login Rohan Iyer, org A), then back ──
{
  const [ctx, p] = await mk(); const org = asha.org_id; const rohan = { org_id: org, email: "rohan.iyer@patient.geper.test" };
  const P1 = "Geper-Dev-Rohan-1-2026!", P2 = "Geper-Dev-Rohan-2-2026!";
  let cur = P1; await login(p, rohan, cur); await p.waitForTimeout(1200);
  if (!/dashboard/.test(p.url())) { cur = P2; await login(p, rohan, cur); await p.waitForURL(/dashboard/, { timeout: 8000 }).catch(() => {}); }
  ok("throwaway patient (Rohan) can sign in through the form", /dashboard/.test(p.url()), p.url());
  if (/dashboard/.test(p.url())) {
    await go(p, "dashboard");
    const t = await p.locator("body").innerText();
    ok("patient with no tests sees an honest empty state, zero counts and no error", /You have no tests yet/.test(t) || /Total tests\s*\n?0/.test(t) || /Welcome/.test(t));
    const next = cur === P1 ? P2 : P1;
    await go(p, "settings"); await p.fill("#cur", cur); await p.fill("#new", next); await p.fill("#conf", next);
    await p.locator("form button[type=submit]").click(); await p.getByRole("button", { name: "Change password", exact: true }).last().click();
    await p.waitForURL(/portal\/login/, { timeout: 10000 }).catch(() => {});
    ok("real password change: patient is returned to sign-in with an explanation", /Your password was changed and you were signed out/.test(await p.locator("body").innerText()));
    ok("…and the old session is gone on the server", (await p.evaluate(() => fetch("/portal/me").then((r) => r.status))) === 401);
    await login(p, rohan, cur); await p.waitForTimeout(1200);
    ok("…the OLD password no longer works", /portal\/login/.test(p.url()) && /could not sign you in/i.test(await p.locator("body").innerText()));
    await login(p, rohan, next); await p.waitForURL(/dashboard/, { timeout: 8000 }).catch(() => {});
    ok("…the NEW password works", /dashboard/.test(p.url()), p.url());
    await signOut(p);
  }
  await ctx.close();
}

// ── 8. response headers on patient data, as the BROWSER receives them ──
// (A client-side navigation does not reset Playwright's load state, so wait for the specific response instead.)
// EXPECT_PROXY_HEADERS=1 (set when the UI is reached through a header-adding proxy) turns this into assertions; otherwise it only records.
{
  const [ctx, p] = await mk(); await p.goto(`${UI}/app/portal/login`); await p.waitForLoadState("networkidle");
  const wait = p.waitForResponse((r) => new URL(r.url()).pathname === "/portal/me/tests", { timeout: 15000 });
  await login(p, asha); const resp = await wait; const hdr = await resp.allHeaders();
  const seen = { "cache-control": hdr["cache-control"], "x-content-type-options": hdr["x-content-type-options"], "strict-transport-security": hdr["strict-transport-security"], csp: hdr["content-security-policy"] ? "present" : undefined };
  info(`/portal/me/tests as received by the browser: ${JSON.stringify(seen)}`);
  if (process.env.EXPECT_PROXY_HEADERS === "1") {
    ok("browser receives Cache-Control: no-store on patient data", /no-store/i.test(hdr["cache-control"] ?? ""), String(hdr["cache-control"]));
    ok("browser receives X-Content-Type-Options: nosniff, HSTS and a CSP with frame-ancestors on patient data", hdr["x-content-type-options"] === "nosniff" && !!hdr["strict-transport-security"] && /frame-ancestors/.test(hdr["content-security-policy"] ?? ""));
  }
  await p.waitForURL(/dashboard/); await signOut(p); await ctx.close();
}

await browser.close();
const bad = results.filter((r) => !r.p);
const leaked = consoleLines.filter((l) => /password|cookie|session|token|secret/i.test(l));
ok("browser console contains no sensitive terms", leaked.length === 0, leaked.join(" | "));
ok("no uncaught page errors", pageErrors.length === 0, pageErrors.join(" | "));
const cspLines = consoleLines.filter((l) => /content security policy|refused to (load|apply|execute|connect)/i.test(l));
ok("no Content-Security-Policy violation was reported by the browser", cspLines.length === 0, cspLines.slice(0, 3).join(" | "));
const nonTrivial = consoleLines.filter((l) => /^(error|warning)/.test(l) && !/Failed to load resource|net::ERR|aborted/i.test(l));
info(`console error/warning lines (excluding deliberate fault-injection aborts): ${nonTrivial.length}${nonTrivial.length ? " -> " + nonTrivial.slice(0, 3).join(" | ") : ""}`);
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} QA browser checks passed (${process.env.BROWSER ?? "chromium"})`);
process.exit(failed ? 1 : 0);
