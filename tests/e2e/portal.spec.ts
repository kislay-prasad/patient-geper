import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const seed = JSON.parse(readFileSync(process.env.GEPER_SEED_FILE ?? ".dev-stack/seed.json", "utf8"));
const SHOTS = process.env.GEPER_SCREENSHOTS;

let problems: string[] = [];
test.beforeEach(({ page }) => {
  problems = [];
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  // the browser itself logs every non-2xx answer ("Failed to load resource"); those are expected here and asserted on screen
  page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) problems.push(m.text()); });
  page.on("request", (r) => { const u = new URL(r.url()); if (u.hostname !== "localhost") problems.push(`third-party request: ${u.origin}`); });
});
test.afterEach(async ({ page }) => {
  // the backend allows a limited number of live sessions per patient, so every test ends its own
  await page.request.post("/portal/logout").catch(() => undefined);
  expect(problems).toEqual([]);
});

async function signIn(page: Page, email = "alex@example.test", password: string = seed.password) {
  await page.goto("/app/portal/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const h1 = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

/** WCAG A and AA rules that can be checked automatically, and no sideways scrolling. */
async function check(page: Page, name: string) {
  await expect(page.locator(".skeleton")).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), name).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} overflows`).toBeLessThanOrEqual(0);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${test.info().project.name}-${name}.png`), fullPage: true });
}

async function nav(page: Page, label: string) {
  const menu = page.getByRole("button", { name: "Menu" });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("navigation", { name: "Portal" }).getByRole("link", { name: label }).click();
}

test("sign-in page, refusal and password help", async ({ page }) => {
  await page.goto("/app/portal/dashboard");
  await h1(page, "Patient Portal");
  await expect(page).toHaveURL(/\/app\/portal\/login$/);
  await check(page, "login");
  await signIn(page, "alex@example.test", "a wrong password value");
  await expect(page.getByRole("alert")).toContainText("We couldn't sign you in");
  await page.getByText("Forgotten your password").click();
  await expect(page.getByText("Contact your hospital. They create")).toBeVisible();
  await check(page, "login-refused");
});

test("every page for a patient with records", async ({ page }) => {
  await signIn(page);
  await h1(page, "Hello, Alex");
  await expect(page.getByRole("list", { name: "Testing overview" })).toContainText("6 Total tests");
  await check(page, "dashboard");
  const narrow = page.viewportSize()!.width <= 896;
  await expect(page.getByRole("button", { name: "Menu" })).toBeVisible({ visible: narrow });

  await nav(page, "My tests");
  await h1(page, "My tests");
  await page.getByLabel("Status").selectOption("attention");
  await expect(page.getByRole("link", { name: "Metabolic Panel" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cardiac Gene Panel" })).toHaveCount(0);
  await page.getByLabel("Status").selectOption("all");
  await check(page, "tests");

  await page.getByRole("link", { name: "Cardiac Gene Panel" }).click();
  await h1(page, "Cardiac Gene Panel");
  await expect(page.getByRole("list", { name: "Test progress" }).getByRole("listitem")).toHaveCount(6);
  await check(page, "test-detail");

  await nav(page, "My reports");
  await h1(page, "My reports");
  await check(page, "reports");

  await page.goto(`/app/portal/reports/${seed.alex.amendment_report_id}`);
  await h1(page, "Hereditary Cancer Panel report");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download report (PDF)" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^genetic-report-\d{4}-\d{2}-\d{2}\.pdf$/);
  expect(readFileSync((await download.path())!).subarray(0, 5).toString()).toBe("%PDF-");
  await expect(page.getByText("Version 2 (this page)")).toBeVisible();
  await check(page, "report-amended");

  await page.goto(`/app/portal/reports/${seed.alex.withdrawn_report_id}`);
  await expect(page.getByRole("alert")).toContainText("Withdrawn");
  await check(page, "report-withdrawn");

  for (const [label, title] of [["Timeline", "Timeline"], ["Health trends", "Health trends"], ["Profile", "Profile"], ["Privacy & consent", "Privacy & consent"], ["Settings", "Settings"]]) {
    await nav(page, label);
    await h1(page, title);
    await check(page, title.toLowerCase().replace(/[^a-z]+/g, "-"));
  }

  // nothing about the patient or the session is kept in the browser's storage or readable by script
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie])).toEqual([0, 0, ""]);
});

test("empty states for a patient with nothing yet", async ({ page }) => {
  await signIn(page, "blair@example.test");
  await expect(page.getByRole("heading", { name: "No tests yet" })).toBeVisible();
  await check(page, "empty-dashboard");
  await nav(page, "My reports");
  await expect(page.getByRole("heading", { name: "No reports yet" })).toBeVisible();
});

test("an address at two hospitals asks which one", async ({ page }) => {
  await signIn(page, "sam@example.test");
  await expect(page.getByRole("radio")).toHaveCount(2);
  await check(page, "login-choose-hospital");
  await page.getByLabel("Synthetic South Hospital").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await h1(page, "Hello, Sam");
  await expect(page.getByRole("link", { name: /Southern Panel/ }).first()).toBeVisible();
});

test("another patient's report is not available and the session stays", async ({ page }) => {
  await signIn(page, "blair@example.test");
  await h1(page, /Hello/);
  await page.goto(`/app/portal/reports/${seed.alex.amendment_report_id}`);
  await h1(page, "Report not available");
  // still signed in (the menu is collapsed on small screens)
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.getByText("Hereditary")).toHaveCount(0);
});

test("service failure shows an error that can be retried", async ({ page }) => {
  await signIn(page);
  await h1(page, "Hello, Alex");
  await page.route("**/portal/me/reports", (r) => r.fulfill({ status: 500, body: "Traceback: internal" }));
  await nav(page, "My reports");
  await h1(page, "My reports"); // the dashboard being left has alerts of its own
  await expect(page.getByRole("alert")).toContainText("having a problem");
  await expect(page.getByText("Traceback")).toHaveCount(0);
  await check(page, "error");
  await page.unroute("**/portal/me/reports");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: /report$/ }).first()).toBeVisible();
});

test("an assigned password must be replaced first", async ({ page }) => {
  await signIn(page, "casey@example.test", seed.temporary_password);
  await h1(page, "Choose a new password");
  await page.goto("/app/portal/reports");
  await h1(page, "Choose a new password");
  await check(page, "forced-password-change");
});

test("session expiry, sign-out confirmation and Back after sign-out", async ({ page, context }) => {
  await signIn(page);
  await h1(page, "Hello, Alex");
  await context.clearCookies();
  await nav(page, "Timeline");
  await expect(page.getByText("Your session has expired")).toBeVisible();

  await signIn(page);
  await h1(page, /Hello|Timeline/);
  await page.getByRole("button", { name: "Sign out" }).click();
  const dialog = page.getByRole("dialog", { name: "Sign out?" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Sign out" }).click();
  await dialog.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("You have signed out.")).toBeVisible();
  await page.goBack();
  await h1(page, "Patient Portal");
  await expect(page.getByText("Alex Synthetic")).toHaveCount(0);
});

test("keyboard: skip link and visible focus", async ({ page }) => {
  await signIn(page);
  await h1(page, "Hello, Alex");
  await page.reload();
  await h1(page, "Hello, Alex");
  await expect(page.getByRole("list", { name: "Testing overview" })).toBeVisible();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).not.toBe("none");
});

test("small phone width: nothing scrolls sideways, and the menu opens, closes and navigates", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await signIn(page);
  await h1(page, "Hello, Alex");
  await check(page, "dashboard-320");
  const menu = page.getByRole("button", { name: "Menu" });
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await check(page, "menu-320");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeFocused();
  for (const label of ["My tests", "My reports", "Timeline", "Privacy & consent", "Settings"]) {
    await nav(page, label);
    await h1(page, label);
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await check(page, `${label.toLowerCase().replace(/[^a-z]+/g, "-")}-320`);
  }
});

test("every warning on the dashboard leads to its own record", async ({ page }) => {
  await signIn(page);
  await h1(page, "Hello, Alex");
  const links = page.getByRole("region", { name: /Needs your attention/ }).getByRole("link");
  await expect(links).toHaveCount(3);
  const targets = await links.evaluateAll((all) => all.map((a) => a.getAttribute("href")!));
  expect(new Set(targets).size).toBe(3);
  for (const target of targets) {
    await page.goto(target);
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(/not found|not available/i);
  }
});

test("clicking every test and report link opens a page", async ({ page }) => {
  await signIn(page);
  await h1(page, "Hello, Alex");
  for (const [list, section] of [["My tests", "tests"], ["My reports", "reports"]]) {
    await nav(page, list);
    await h1(page, list);
    const links = page.getByRole("main").locator(`a[href^="/app/portal/${section}/"]`);
    await expect(links.first()).toBeVisible();
    const count = await links.count();
    for (let i = 0; i < count; i++) {
      // clicked, not typed into the address bar: this is what fetches the page's code
      const href = await links.nth(i).getAttribute("href");
      await links.nth(i).click();
      await expect(page).toHaveURL(new RegExp(`${href}$`));
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await nav(page, list);
      await h1(page, list);
    }
  }
});

test("a page whose code cannot be fetched says so instead of going blank", async ({ page }) => {
  await signIn(page);
  await h1(page, "Hello, Alex");
  await page.route("**/assets/TestDetail-*.js", (r) => r.abort());
  await nav(page, "My tests");
  await page.getByRole("link", { name: "Hearing Loss Panel" }).click();
  await expect(page.getByRole("alert")).toContainText("This page couldn't be opened");
  await check(page, "page-failed");
  await nav(page, "My reports"); // the rest of the portal still works
  await h1(page, "My reports");
  await page.unroute("**/assets/TestDetail-*.js");
  await nav(page, "My tests");
  await page.getByRole("link", { name: "Hearing Loss Panel" }).click();
  await page.getByRole("button", { name: "Reload the page" }).click();
  await h1(page, "Hearing Loss Panel");
  problems = []; // the failure was the point of this test, and the browser reports it
});

test("sign-in shows the pencil title in the box above the form, loops it, pauses it, and respects reduced motion", async ({ page }) => {
  const unwritten = () => page.locator(".gfp-ink path").evaluateAll((all) => all.filter((p) => getComputedStyle(p).visibility !== "visible" || Math.abs(parseFloat(getComputedStyle(p).strokeDashoffset)) > 0.01).length);
  await page.goto("/app/portal/login");
  const title = page.getByRole("img", { name: "MY GE FILE" });
  await expect(title).toBeVisible();
  await expect(page.getByText("Your genetic tests and reports, in one place.")).toBeVisible();
  await expect(page.getByText(/Follow each stage|once they are approved|consent your hospital has recorded/)).toHaveCount(0);
  await expect.poll(unwritten, { timeout: 6000 }).toBe(0);
  const box = (await title.boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(656 / 160, 1); // never stretched
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect(page.locator(".auth-card").getByRole("img", { name: "MY GE FILE" })).toBeVisible();
  expect(box.y + box.height).toBeLessThanOrEqual((await page.getByLabel("Email address").boundingBox())!.y);
  await expect(page.getByText("Sign in to follow your genetic tests")).toHaveCount(0);
  await expect(page.locator(".auth-card .logo")).toHaveCount(0);
  await expect.poll(unwritten, { timeout: 8000, intervals: [100] }).toBeGreaterThan(0); // it writes again
  await page.getByRole("button", { name: "Pause animation" }).click();
  expect(await unwritten()).toBe(0);
  await page.waitForTimeout(1000);
  expect(await unwritten()).toBe(0);
  await check(page, "login-pencil");
  await page.getByRole("button", { name: "Play animation" }).click();
  await expect.poll(unwritten, { intervals: [100] }).toBeGreaterThan(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(title).toBeVisible();
  expect(await unwritten()).toBe(0);
  await expect(page.getByRole("button", { name: /animation/ })).toHaveCount(0);
});

test("health trends is a calm empty state that leads to the timeline and requests no measurements", async ({ page }) => {
  await signIn(page);
  await h1(page, /Hello/);
  const requests: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/portal/me/")) requests.push(r.url()); });
  await nav(page, "Health trends");
  await h1(page, "Health Trends");
  await expect(page.getByRole("heading", { name: "No measurements are available" })).toBeVisible();
  await check(page, "trends-empty");
  expect(requests).toEqual([]);
  await page.getByRole("link", { name: "View your timeline" }).click();
  await h1(page, "Timeline");
});

test("no staff area exists", async ({ page }) => {
  for (const path of ["/app/hospital", "/app/login", "/app/admin"]) {
    await page.goto(path);
    await h1(page, "Patient Portal");
    await expect(page.getByText(/staff|hospital sign|administrator/i)).toHaveCount(0);
  }
});
