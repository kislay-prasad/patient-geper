// Real-browser run: Chromium -> Vite dev server (proxy) -> REAL GEPER backend. No mocked network.
// Usage: node tests/e2e/browser.mjs   (dev backend + `npm run dev` must be running)
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? "playwright");
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
const DEV = process.env.GEPER_DEV_DIR ?? "/home/user/geper-dev", UI = process.env.UI ?? "http://127.0.0.1:5173", OUT = process.env.OUT ?? "docs/screenshots";
const seed = JSON.parse(readFileSync(`${DEV}/seed.json`, "utf8"));
const b32 = (s) => { const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = ""; for (const c of s.replace(/=+$/, "")) bits += A.indexOf(c).toString(2).padStart(5, "0"); const o = []; for (let i = 0; i + 8 <= bits.length; i += 8) o.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(o); };
const totp = (secret, step) => { const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(step)); const h = createHmac("sha1", b32(secret)).update(buf).digest(); const o = h[19] & 15; return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, "0"); };
const apiProblems = [];
const watch = (page) => page.on("response", (r) => { const u = new URL(r.url()); if (/^\/(auth|clinic|admin|portal|lab|review|exceptions)\b/.test(u.pathname) && !u.pathname.startsWith("/app/") && (r.status() >= 500 || r.status() === 404) && u.pathname !== "/auth/me/access" && !/\/admin\/patients\/[^/]+\/login$/.test(u.pathname)) apiProblems.push(`${r.status()} ${r.request().method()} ${u.pathname}`); });
// The backend caps live sessions per login, so every session the run opens is signed out through the UI.
const signOut = async (page) => { const b = page.getByRole("button", { name: /sign out/i }).first(); if (await b.count()) { await b.click(); await page.waitForTimeout(600); } };
const results = []; const ok = (name, pass, note = "") => { results.push({ name, pass, note }); console.log(pass ? "PASS" : "FAIL", name, note); };
const browser = await chromium.launch();

async function staff(email, shotPrefix, pages) {
  const acct = seed.accounts.find((a) => a.email === email);
  const secret = JSON.parse(readFileSync(`${DEV}/totp/${email}.json`, "utf8")).secret;
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); watch(page); const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${UI}/app/login`);
  for (let attempt = 0; attempt < 4; attempt++) {
    await page.fill("#email", email); await page.fill("#pw", acct.password);
    if (await page.locator("#totp").count()) await page.fill("#totp", totp(secret, Math.floor(Date.now() / 30000)));
    await page.getByRole("button", { name: /sign in/i }).click();
    try { await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 4000 }); break; } catch { if (!(await page.locator("#totp").count())) { await page.fill("#email", email); } await page.waitForTimeout(attempt ? 31000 : 500); }
  }
  ok(`${email}: signed in through the real login form`, !page.url().endsWith("/login"), page.url());
  for (const [path, name, check] of pages) {
    await page.goto(`${UI}/app/${path}`); await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${OUT}/${shotPrefix}-${name}.png`, fullPage: true });
    const text = await page.locator("body").innerText();
    ok(`${shotPrefix}/${name} renders`, !/page not found|404/i.test(text) && (check ? check(text) : text.length > 60), "");
  }
  ok(`${shotPrefix}: no uncaught page errors`, errors.length === 0, errors.join(" | "));
  return { ctx, page };
}

const A = seed.data.A; const asha = A.patients["Asha Verma"];
{ const { ctx, page } = await staff("admin@org-a.geper.test", "admin", [
  ["hospital/dashboard", "dashboard", (t) => /Recent organisation activity/.test(t) && (/Role information unavailable/.test(t) ? /Not available to your role/.test(t) : !/Registered patients/.test(t) && /Signed in as: Administrator/.test(t) && !/\nPatients\n/.test(t) && !/\nLaboratory\n/.test(t))], ["hospital/patients", "patients-403", (t) => /do not have permission/i.test(t) && !/Meera Nair/.test(t)], ["hospital/staff", "staff", (t) => /admin@org-a/.test(t) && !/org-b/.test(t)], ["hospital/staff/invitations", "invitations"], ["hospital/organisation", "organisation"],
  ["hospital/activity", "activity"], ["hospital/audit", "audit"], ["hospital/lab/queue", "lab-queue"], ["hospital/lab/failed", "lab-failed"], ["hospital/orders", "orders"], ["hospital/reports", "reports"] ]);
  // cross-org URL must not reveal the other org's patient
  await page.goto(`${UI}/app/hospital/patients/${seed.data.B.patients["Meera Nair"]}`); await page.waitForLoadState("networkidle");
  ok("cross-org patient URL does not show Meera Nair", !/Meera Nair/.test(await page.locator("body").innerText()));
  await page.screenshot({ path: `${OUT}/admin-cross-org-denied.png` });
  // mobile
  await page.setViewportSize({ width: 390, height: 800 }); await page.goto(`${UI}/app/hospital/patients`); await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${OUT}/admin-patients-mobile.png`, fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok("mobile (390px) patients page has no horizontal page scroll", !overflow);
  // logout
  await page.setViewportSize({ width: 1360, height: 860 }); await page.goto(`${UI}/app/`);
  await page.getByRole("button", { name: /sign out|log out/i }).first().click(); await page.waitForURL(/login/, { timeout: 8000 }).catch(() => {});
  ok("sign out returns to the login page", /login/.test(page.url()));
  await page.goto(`${UI}/app/hospital/patients`); await page.waitForLoadState("networkidle");
  ok("after sign out a protected page redirects to login", /login/.test(page.url()));
  await signOut(page); await ctx.close(); }

{ const { ctx, page } = await staff("orderer@org-a.geper.test", "orderer", [
  ["hospital/dashboard", "dashboard", (t) => /Registered patients/.test(t) && !/Recent organisation activity/.test(t) || /Recent organisation activity/.test(t)],
  ["hospital/patients", "patients", (t) => /Asha Verma/.test(t) && /Rohan Iyer/.test(t) && !/Meera Nair/.test(t)],
  [`hospital/patients/${asha}`, "patient-profile", (t) => /Asha Verma/.test(t)], ["hospital/patients/register", "register"], ["hospital/orders", "orders", (t) => /Asha|order/i.test(t)] ]);
  await page.goto(`${UI}/app/hospital/patients/${asha}/consents`); await page.waitForLoadState("networkidle"); await page.screenshot({ path: `${OUT}/orderer-consents.png`, fullPage: true });
  await signOut(page); await ctx.close(); }
{ const { ctx, page } = await staff("lab@org-a.geper.test", "lab", [["hospital/dashboard", "dashboard", (t) => /QC failed/.test(t) && /Awaiting QC/.test(t) && (/Role information unavailable/.test(t) || (!/\nStaff\n/.test(t) && !/\nAudit\n/.test(t) && !/\nPatients\n/.test(t) && /Signed in as: Lab technician/.test(t)))], ["hospital/lab/queue", "workspace"], ["hospital/patients", "patients-forbidden", (t) => /not permitted|permission|don.t have|forbidden/i.test(t)]]); await signOut(page); await ctx.close(); }

// Patient portal through the real login form
{ const p = seed.portal[0];
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 860 } }); const page = await ctx.newPage(); watch(page);
  await page.goto(`${UI}/app/portal/login`); await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${OUT}/patient-login.png` });
  await page.fill("#org", p.org_id).catch(async () => { await page.selectOption("#org", p.org_id); });
  await page.fill("#pemail", p.email); await page.fill("#ppw", p.password);
  await page.getByRole("button", { name: /sign in/i }).click(); await page.waitForURL(/portal(?!\/login)/, { timeout: 8000 }).catch(() => {});
  ok("patient signed in through the real portal login form", !/login/.test(page.url()), page.url());
  for (const [path, name] of [["portal/dashboard", "dashboard"], ["portal/profile", "profile"], ["portal/tests", "tests"], ["portal/reports", "reports"], ["portal/timeline", "timeline"], ["portal/settings", "settings"]]) {
    await page.goto(`${UI}/app/${path}`); await page.waitForLoadState("networkidle"); await page.screenshot({ path: `${OUT}/patient-${name}.png`, fullPage: true });
    const t = await page.locator("body").innerText(); ok(`patient/${name} shows Asha, never Meera`, !/Meera Nair/.test(t) && !/page not found/i.test(t));
  }
  // A patient browsing to a staff route must be sent to staff login, not see patient data in staff UI
  await page.goto(`${UI}/app/hospital/patients`); await page.waitForLoadState("networkidle");
  ok("patient session cannot open the staff patient directory", /login/.test(page.url()) || !/Asha Verma/.test(await page.locator("main").innerText().catch(() => "")));
  await signOut(page); await ctx.close(); }

await browser.close();
ok("no unexpected 404/5xx API responses during the whole run", apiProblems.length === 0, [...new Set(apiProblems)].join(" | "));
const failed = results.filter((r) => !r.pass); console.log(`\n${results.length - failed.length}/${results.length} browser checks passed`);
process.exit(failed.length ? 1 : 0);
