import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { calls, renderAt, serve, signedIn, type Routes } from "./fixtures";

const anonymous: Routes = { "GET /portal/me": { status: 401 } };
const ID = "11111111-1111-4111-8111-111111111111";
const card = { listing_id: ID, name: "Example Hospital", city: "Exampleton", region: "North", country: "IN", services: ["Genetic counselling"], has_logo: false, synthetic: true };
const detail = {
  ...card, address_line1: "1 Example Street", address_line2: null, postal_code: "000000", phone: "+00 000 000 200",
  email: "records@example.test", website: "https://example.test/genetics", confirmed_on: "2026-12-01",
};
const LIST = "GET /directory/hospitals?limit=12";
const directory = (items: unknown[] = [card], has_more = false): Routes => ({
  ...anonymous,
  "GET /directory/locations": { body: items.length ? [{ country: "IN", region: "North", city: "Exampleton" }] : [] },
  [LIST]: { body: { items, has_more } },
});
const heading = (name: string) => screen.findByRole("heading", { level: 1, name });

describe("hospital directory", () => {
  it("lists hospitals to an anonymous visitor, with no credential and no patient request", async () => {
    const fn = serve(directory());
    renderAt("/hospitals");
    await screen.findByRole("link", { name: "Example Hospital" });
    expect(screen.getByText("Exampleton, North, India")).toBeVisible();
    expect(screen.getByText("Synthetic test hospital")).toBeVisible();
    expect(document.querySelector("img.directory-logo")).toBeNull(); // no logo supplied, none drawn
    expect(calls(fn).filter((c) => c.includes("/portal/me/"))).toEqual([]);
    for (const [url, init] of fn.mock.calls) if (url.startsWith("/directory/")) expect(init?.credentials).toBe("omit");
    expect(screen.queryByRole("button", { name: /select|book|order/i })).toBeNull();
  });

  it("searches by name and filters by location", async () => {
    const fn = serve({
      ...directory(),
      "GET /directory/hospitals?limit=12&q=nowhere": { body: { items: [], has_more: false } },
      "GET /directory/hospitals?limit=12&country=IN": { body: { items: [card], has_more: false } },
    });
    renderAt("/hospitals");
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Hospital name or city"), "nowhere");
    await user.click(screen.getByRole("button", { name: "Search" }));
    await screen.findByText("No hospitals match your search");
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    await screen.findByRole("link", { name: "Example Hospital" });
    await user.selectOptions(screen.getByLabelText("Country"), "India");
    await waitFor(() => expect(calls(fn)).toContain("GET /directory/hospitals?limit=12&country=IN"));
  });

  it("says when no hospital is listed yet", async () => {
    serve(directory([]));
    renderAt("/hospitals");
    await screen.findByText("No hospitals are listed yet");
    expect(screen.queryByRole("search")).toBeNull();
  });

  it("offers a retry when the directory cannot be reached", async () => {
    const routes = directory();
    let up = false;
    routes[LIST] = () => (up ? { body: { items: [card], has_more: false } } : { network: true });
    serve(routes);
    renderAt("/hospitals");
    const retry = await screen.findByRole("button", { name: "Try again" });
    up = true;
    await userEvent.click(retry);
    await screen.findByRole("link", { name: "Example Hospital" });
  });

  it("pages through results", async () => {
    const fn = serve({ ...directory([card], true), "GET /directory/hospitals?limit=12&offset=12": { body: { items: [card], has_more: false } } });
    renderAt("/hospitals");
    await userEvent.click(await screen.findByRole("button", { name: "Next" }));
    await waitFor(() => expect(calls(fn)).toContain("GET /directory/hospitals?limit=12&offset=12"));
  });

  it("shows a hospital's recorded contacts and the date they were confirmed", async () => {
    serve({ ...anonymous, [`GET /directory/hospitals/${ID}`]: { body: detail } });
    renderAt(`/hospitals/${ID}`);
    await heading("Example Hospital");
    expect(screen.getByRole("link", { name: "Call" })).toHaveAttribute("href", "tel:+00000000200");
    expect(screen.getByRole("link", { name: "Email" })).toHaveAttribute("href", "mailto:records@example.test");
    expect(screen.queryByRole("link", { name: /Website/ })).toBeNull(); // replaced by instant appointment
    expect(screen.getByText(/Details last confirmed on/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Sign In" })).toBeVisible();
  });

  it("draws no link for what is missing or unsafe", async () => {
    serve({ ...anonymous, [`GET /directory/hospitals/${ID}`]: { body: { ...detail, phone: "ext. 4, ask for records", email: null, website: "javascript:alert(1)", services: [] } } });
    renderAt(`/hospitals/${ID}`);
    await heading("Example Hospital");
    expect(screen.queryByRole("link", { name: /^(Call|Email)$|Website/ })).toBeNull();
    expect(screen.getByText("This hospital has not listed its services.")).toBeVisible();
  });

  it("says when a hospital is not listed", async () => {
    serve(anonymous);
    renderAt(`/hospitals/${ID}`);
    await heading("This hospital is not listed");
  });

  it("stays open to a signed-in patient, with a way back", async () => {
    serve({ ...directory(), ...signedIn() });
    renderAt("/hospitals");
    await screen.findByRole("link", { name: "Back to your portal" });
    await screen.findByRole("link", { name: "Example Hospital" });
  });
});
