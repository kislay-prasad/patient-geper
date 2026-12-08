import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { calls, renderAt, serve, type Routes } from "./fixtures";

const ID = "11111111-1111-4111-8111-111111111111";
const hospital = {
  listing_id: ID, name: "Example Hospital", city: "Exampleton", region: null, country: "IN", services: [], has_logo: false, synthetic: true,
  address_line1: null, address_line2: null, postal_code: null, phone: "+00 000 000 200", email: null, website: "https://example.test", confirmed_on: "2026-12-01",
};
const schedule = { bookable: true, timezone: "Asia/Kolkata", slot_minutes: 30, hours: [{ weekday: 0, opens: "09:30", closes: "12:00" }], first_date: "2027-01-04", last_date: "2027-03-05" };
const SLOTS = `GET /booking/hospitals/${ID}/slots?date=2027-01-04&at=08%3A00`;
const routes: Routes = {
  "GET /portal/me": { status: 401 },
  [`GET /directory/hospitals/${ID}`]: { body: hospital },
  [`GET /booking/hospitals/${ID}`]: { body: schedule },
  [SLOTS]: { body: { requested: "2027-01-04T08:00", requested_available: false, slots: ["2027-01-04T09:30", "2027-01-04T10:00"] } },
};
const booked = { reference: "MGF-AAAA-BBBB", hospital_name: "Example Hospital", starts_at: "2027-01-04T09:30", timezone: "Asia/Kolkata", sending_to_hospital: false };

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("heading", { name: "When would you like to come?" });
  await user.type(screen.getByLabelText("Preferred date"), "2027-01-04");
  await user.type(screen.getByLabelText("Preferred time"), "08:00");
  await user.click(screen.getByRole("button", { name: "Check availability" }));
  await screen.findByText("That time is not available. These are the closest free times.");
  await user.click(screen.getByRole("radio", { name: /09:30/ }));
  await user.type(screen.getByLabelText("Your name"), "Test Person");
  await user.type(screen.getByLabelText("Phone number"), "+00 000 000 999");
}

describe("instant appointment", () => {
  it("replaces the website button on a hospital that takes bookings", async () => {
    serve(routes);
    renderAt(`/hospitals/${ID}`);
    expect(await screen.findByRole("link", { name: "Book instant appointment" })).toHaveAttribute("href", `/hospitals/${ID}/appointment`);
    expect(screen.queryByRole("link", { name: /Website/ })).toBeNull();
  });

  it("offers no booking button where there are no hours or the service is down", async () => {
    for (const reply of [{ body: { bookable: false } }, { network: true }]) {
      serve({ ...routes, [`GET /booking/hospitals/${ID}`]: reply });
      const page = renderAt(`/hospitals/${ID}`);
      await screen.findByText("Online appointments are not available for this hospital yet.");
      expect(screen.queryByRole("link", { name: "Book instant appointment" })).toBeNull();
      page.unmount();
    }
  });

  it("matches the wanted time, needs consent, and shows the code only once the service confirms", async () => {
    const fn = serve({ ...routes, "POST /booking/appointments": { status: 201, body: booked } });
    renderAt(`/hospitals/${ID}/appointment`);
    const user = userEvent.setup();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Book appointment" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Tick the box");
    expect(calls(fn).filter((c) => c.startsWith("POST /booking"))).toEqual([]);
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Book appointment" }));
    expect(await screen.findByText("MGF-AAAA-BBBB")).toBeVisible();
    expect(screen.getByText(/not yet notified automatically/)).toBeVisible();
    const sent = fn.mock.calls.find(([url]) => url === "/booking/appointments")![1]!;
    expect(sent.credentials).toBe("omit");
    expect(JSON.parse(sent.body as string)).toEqual({ listing_id: ID, starts_at: "2027-01-04T09:30", name: "Test Person", phone: "+00 000 000 999", consent: true });
    expect(calls(fn).filter((c) => c.includes("/portal/me/"))).toEqual([]);
  });

  it("says a request is being sent only when the service says so, and never that the hospital has it", async () => {
    serve({ ...routes, "POST /booking/appointments": { status: 201, body: { ...booked, sending_to_hospital: true } } });
    renderAt(`/hospitals/${ID}/appointment`);
    const user = userEvent.setup();
    await fill(user);
    expect(screen.getByRole("checkbox", { name: /including by email/ })).not.toBeChecked();
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Book appointment" }));
    expect(await screen.findByText(/We are sending your request to the hospital\. Call/)).toBeVisible();
    expect(screen.queryByText(/not yet notified|received|accepted/)).toBeNull();
  });

  it.each([
    [{ status: 409, body: { detail: "slot_taken" } }, "Someone has just taken that time."],
    [{ network: true }, "Nothing has been confirmed."],
  ])("never shows a code when booking fails", async (reply, message) => {
    serve({ ...routes, "POST /booking/appointments": reply });
    renderAt(`/hospitals/${ID}/appointment`);
    const user = userEvent.setup();
    await fill(user);
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Book appointment" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(message));
    expect(screen.queryByText(/MGF-/)).toBeNull();
  });
});
