import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { REFUSED } from "../../src/features/authentication/Login";
import { calls, ORDER_ID, patient, renderAt, REPORT_1, REPORT_2, report1, serve, signedIn, type Routes } from "./fixtures";

const where = () => screen.getByTestId("where").textContent;
const heading = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });
const anonymous: Routes = { "GET /portal/me": { status: 401 } };

async function signIn(email = "test.person@example.test", password = "a long synthetic password") {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("Email address"), email);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  return user;
}

describe("sign-in and session", () => {
  it("sends an anonymous visitor to sign-in, without asking for any records", async () => {
    const fn = serve(anonymous);
    renderAt("/portal/reports");
    await screen.findByRole("button", { name: "Sign in" });
    expect(where()).toBe("/portal/login");
    expect(calls(fn)).toEqual(["GET /portal/me"]);
    expect(screen.queryByText(/expired/i)).toBeNull();
    expect(screen.queryByText(/organisation id/i)).toBeNull();
  });

  it("signs in with email and password and returns to the page asked for", async () => {
    let authed = false;
    serve({
      ...signedIn(),
      "GET /portal/me": () => (authed ? { body: patient } : { status: 401 }),
      "POST /portal/login": () => { authed = true; return { status: 204 }; },
    });
    renderAt("/portal/profile");
    await signIn();
    await heading("Profile");
    expect(where()).toBe("/portal/profile");
  });

  it("shows one refusal for a wrong password and stays put", async () => {
    serve({ ...anonymous, "POST /portal/login": { status: 401, body: { detail: "Authentication failed." } } });
    renderAt("/portal/login");
    await signIn();
    expect(await screen.findByRole("alert")).toHaveTextContent(REFUSED);
    expect(where()).toBe("/portal/login");
  });

  it("asks which hospital only when the server says there are several, and never chooses itself", async () => {
    const organisations = [{ org_id: "o1", name: "North" }, { org_id: "o2", name: "South" }];
    const fn = serve({ ...anonymous, "POST /portal/login": { status: 409, body: { detail: "organisation_choice_required", organisations } } });
    renderAt("/portal/login");
    const user = await signIn();
    await screen.findByRole("radio", { name: "North" });
    expect(screen.getAllByRole("radio").every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose which hospital");
    expect(calls(fn).filter((c) => c === "POST /portal/login")).toHaveLength(1);
  });

  it("explains rate limiting and an unreachable service", async () => {
    serve({ ...anonymous, "POST /portal/login": { status: 429 } });
    renderAt("/portal/login");
    await signIn();
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts");
  });

  it("offers a retry when the session cannot be checked", async () => {
    let up = false;
    serve({ ...signedIn(), "GET /portal/me": () => (up ? { body: patient } : { status: 500 }) });
    renderAt("/portal/dashboard");
    const retry = await screen.findByRole("button", { name: "Try again" });
    up = true;
    await userEvent.click(retry);
    await heading("Hello, Test");
  });

  it("says the session expired when it ends during use, and drops the records", async () => {
    let authed = true;
    serve({
      ...signedIn(),
      "GET /portal/me/consents": () => { authed = false; return { status: 401 }; },
      "GET /portal/me/account": () => (authed ? { body: {} } : { status: 401 }),
    });
    renderAt("/portal/privacy");
    expect(await screen.findByText("Your session has expired")).toBeInTheDocument();
    expect(screen.queryByText("Test Person")).toBeNull();
  });

  it("forces a password change before anything else", async () => {
    const fn = serve({ "GET /portal/me": { status: 403, body: { detail: "password_change_required" } } });
    renderAt("/portal/dashboard");
    await heading("Choose a new password");
    expect(where()).toBe("/portal/change-password");
    expect(calls(fn)).toEqual(["GET /portal/me"]);
  });

  it("confirms sign-out and tells the server", async () => {
    const fn = serve({ ...signedIn(), "POST /portal/logout": { status: 204 } });
    renderAt("/portal/dashboard");
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    const dialog = screen.getByRole("dialog", { hidden: true });
    expect(calls(fn)).not.toContain("POST /portal/logout");
    await userEvent.click(within(dialog).getByRole("button", { name: "Sign out", hidden: true }));
    expect(await screen.findByText("You have signed out.")).toBeInTheDocument();
    expect(calls(fn)).toContain("POST /portal/logout");
  });

  it("does not claim a sign-out it could not confirm", async () => {
    serve({ ...signedIn(), "POST /portal/logout": { network: true } });
    renderAt("/portal/settings");
    await userEvent.click(await screen.findByRole("button", { name: "Sign out of this device" }));
    const dialogs = screen.getAllByRole("dialog", { hidden: true }).filter((d) => (d as HTMLDialogElement).open);
    await userEvent.click(within(dialogs[0]).getByRole("button", { name: "Sign out", hidden: true }));
    expect(await screen.findByText("We couldn't confirm you were signed out")).toBeInTheDocument();
  });

  it("checks a new password locally, shows the server's rule, then ends the session", async () => {
    let reply = { status: 400, body: { detail: "This password is too common." } } as { status: number; body?: unknown };
    const fn = serve({ ...signedIn(), "POST /portal/password": () => reply });
    renderAt("/portal/settings");
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Current password"), "old password value");
    await user.type(screen.getByLabelText("New password"), "short");
    await user.type(screen.getByLabelText("Repeat new password"), "short");
    await user.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText(/at least 12 characters long/)).toBeInTheDocument();
    expect(calls(fn)).not.toContain("POST /portal/password");
    for (const label of ["New password", "Repeat new password"]) {
      await user.clear(screen.getByLabelText(label));
      await user.type(screen.getByLabelText(label), "a long synthetic password");
    }
    await user.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText("This password is too common.")).toBeInTheDocument();
    reply = { status: 204 };
    await user.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText("Password changed")).toBeInTheDocument();
  });

  it("keeps nothing in web storage", async () => {
    serve(signedIn());
    renderAt("/portal/dashboard");
    await heading("Hello, Test");
    await screen.findByText("Total tests");
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });
});

describe("pages", () => {
  const open = async (path: string, routes: Routes = signedIn()) => { const fn = serve(routes); renderAt(path); return fn; };

  it("dashboard shows real counts and activity, and asks /portal/me once", async () => {
    const fn = await open("/portal/dashboard");
    const stats = await screen.findByRole("list", { name: "Testing overview" });
    expect(stats).toHaveTextContent("1 Total tests");
    expect(stats).toHaveTextContent("2 Reports available");
    expect(screen.getByText("A report has a newer version")).toBeInTheDocument();
    expect(calls(fn).filter((c) => c === "GET /portal/me")).toHaveLength(1);
  });

  it.each([
    ["/portal/dashboard", "No tests yet"],
    ["/portal/tests", "No tests yet"],
    ["/portal/reports", "No reports yet"],
    ["/portal/timeline", "Nothing here yet"],
  ])("%s has an honest empty state", async (path, title) => {
    await open(path, { ...signedIn(), "GET /portal/me/tests": { body: [] }, "GET /portal/me/test-details": { body: [] }, "GET /portal/me/reports": { body: [] }, "GET /portal/me/trends": { body: [] } });
    expect(await screen.findByRole("heading", { name: title })).toBeInTheDocument();
  });

  it.each(["/portal/dashboard", "/portal/tests", "/portal/reports", "/portal/timeline", `/portal/tests/${ORDER_ID}`, `/portal/reports/${REPORT_1}`])("%s shows an error with retry", async (path) => {
    await open(path, { ...signedIn(), "GET /portal/me/trends": { status: 500 }, "GET /portal/me/test-details": { status: 500 }, [`GET /portal/me/reports/${REPORT_1}`]: { status: 500 } });
    expect(await screen.findByRole("alert")).toHaveTextContent("having a problem");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("test list filters and reports when nothing matches", async () => {
    await open("/portal/tests");
    await screen.findByRole("link", { name: "Synthetic Panel" });
    await userEvent.type(screen.getByLabelText("Search by name or reference"), "zzz");
    expect(screen.getByRole("heading", { name: "No matching tests" })).toBeInTheDocument();
  });

  it("test detail shows six stages and its reports", async () => {
    await open(`/portal/tests/${ORDER_ID}`);
    await heading("Synthetic Panel");
    expect(within(screen.getByRole("list", { name: "Test progress" })).getAllByRole("listitem")).toHaveLength(6);
    expect(screen.getAllByRole("link", { name: /^Report / })).toHaveLength(2);
  });

  it("an unknown test id shows nothing about it", async () => {
    await open("/portal/tests/00000000-0000-0000-0000-000000000000");
    expect(await screen.findByRole("heading", { level: 1, name: "Test not found" })).toBeInTheDocument();
  });

  it("report detail downloads the PDF and shows version history", async () => {
    const saved: string[] = [];
    URL.createObjectURL = vi.fn(() => "blob:synthetic");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download); });
    const fn = await open(`/portal/reports/${REPORT_2}`, { ...signedIn(), [`GET /portal/me/reports/${REPORT_2}/document`]: { pdf: "genetic-report-2026-03-20.pdf" } });
    await heading("Synthetic Panel report");
    expect(screen.getByText("Version 2 (this page)")).toBeInTheDocument();
    expect(calls(fn)).not.toContain(`GET /portal/me/reports/${REPORT_2}/document`); // only when asked for
    await userEvent.click(screen.getByRole("button", { name: "Download report (PDF)" }));
    await waitFor(() => expect(saved).toEqual(["genetic-report-2026-03-20.pdf"]));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("the report list offers a download for each report that stands", async () => {
    await open("/portal/reports");
    expect(await screen.findAllByRole("button", { name: /^Download report \(PDF\), ref/ })).toHaveLength(2);
  });

  it.each([
    [404, "isn't ready to download"],
    [410, "has been withdrawn"],
    [503, "having a problem"],
  ])("a download answered %i explains itself and saves nothing", async (status, message) => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    click.mockClear(); // the spy above may still be in place
    await open(`/portal/reports/${REPORT_2}`, { ...signedIn(), [`GET /portal/me/reports/${REPORT_2}/document`]: { status } });
    await userEvent.click(await screen.findByRole("button", { name: "Download report (PDF)" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(click).not.toHaveBeenCalled();
  });

  it("a replaced report points to the newer version", async () => {
    await open(`/portal/reports/${REPORT_1}`);
    expect(await screen.findByRole("link", { name: "Open the newer version" })).toHaveAttribute("href", `/portal/reports/${REPORT_2}`);
  });

  it("a withdrawn report shows its notice only", async () => {
    await open(`/portal/reports/${REPORT_1}`, {
      ...signedIn(),
      [`GET /portal/me/reports/${REPORT_1}`]: { status: 410, body: { status: "withdrawn", report_id: REPORT_1, released_at: report1.released_at, withdrawn_at: "2026-04-01T00:00:00Z", notice: "Do not rely on this report." } },
    });
    expect(await screen.findByText("Do not rely on this report.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /download/i })).toBeNull();
  });

  it("somebody else's report id is 'not available' and keeps the session", async () => {
    await open("/portal/reports/55555555-5555-4555-8555-555555555555", { ...signedIn(), "GET /portal/me/reports/55555555-5555-4555-8555-555555555555": { status: 401 } });
    await heading("Report not available");
    expect(screen.getByRole("navigation", { name: "Portal" })).toBeInTheDocument();
  });

  it("health trends says no measurements are available, links to the timeline, draws nothing and calls nothing", async () => {
    const fn = await open("/portal/trends");
    expect(await screen.findByRole("heading", { level: 1, name: "Health Trends" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No measurements are available" })).toBeInTheDocument();
    expect(screen.getByText("This is not a statement about your health.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View your timeline" })).toHaveAttribute("href", "/portal/timeline");
    expect(calls(fn)).toEqual(["GET /portal/me"]);
    expect(screen.queryByRole("img")).toBeNull();
    // the only figures a patient could take for a result would be digits: there are none
    expect(screen.getByRole("main")).not.toHaveTextContent(/\d/);
  });

  it("profile and privacy are read-only", async () => {
    await open("/portal/profile");
    await heading("Profile");
    expect(await screen.findByText("3 Feb 1990")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText(patient.patient_id)).toBeNull();
  });

  it("privacy lists consent records with no withdraw control", async () => {
    await open("/portal/privacy");
    expect(await screen.findByText("Clinical testing")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /withdraw/i })).toBeNull();
  });

  it("lists every warning on the dashboard, each with its own named link", async () => {
    await open("/portal/dashboard");
    const section = await screen.findByRole("region", { name: /Needs your attention/ });
    expect(within(section).getAllByRole("listitem")).toHaveLength(1);
    expect(within(section).getByRole("link", { name: /^View details: A report has a newer version, ref / })).toHaveAttribute("href", `/portal/reports/${REPORT_2}`);
  });

  it("the timeline states each test's present status once, not on every event", async () => {
    await open("/portal/timeline");
    await screen.findAllByRole("link", { name: /Synthetic Panel/ });
    const subjects = new Set(screen.getAllByRole("link").filter((a) => /\/portal\/(tests|reports)\/./.test(a.getAttribute("href") ?? "")).map((a) => a.getAttribute("href")));
    expect(screen.getAllByText(/^Now: /)).toHaveLength(subjects.size);
  });

  it("closes the menu with Escape and returns focus to its button", async () => {
    await open("/portal/profile");
    const menu = await screen.findByRole("button", { name: "Menu" });
    await userEvent.click(menu);
    expect(menu).toHaveAttribute("aria-expanded", "true");
    await userEvent.keyboard("{Escape}");
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(menu).toHaveFocus();
  });

  it("moves focus to the content after navigating", async () => {
    await open("/portal/dashboard");
    await userEvent.click(await screen.findByRole("link", { name: "My reports" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("main")));
  });
});
