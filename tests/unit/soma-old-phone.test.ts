import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../../src/services/api-client";
import { continueBooking, startBooking, type Clinic } from "../../src/utils/soma-booking";

const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toISOString().slice(0, 10);
const clinic: Clinic = {
  listingId: "l1", doctors: [], firstDate: day(0), lastDate: day(60), free: false, patientName: "Test Patient", hospitalPhone: null,
  match: vi.fn(async (date: string, time: string) => ({ requested: `${date}T${time}`, requested_available: true, slots: [] })),
  book: vi.fn(),
};
const OLD = "9876543210";
const asked = () => startBooking("book an appointment tomorrow at 11 am", false, clinic, "en", OLD);

describe("a patient who has booked before", () => {
  it("is asked whether to use the old number", async () => {
    const turn = await asked();
    expect(turn.say).toBe("askOldPhone");
    expect(turn.detail).toBe(OLD);
  });

  it.each(["old number", "Use the old one", "the same number", "yes", "पुराना वाला"])("goes ahead with it on %s", async (reply) => {
    const turn = await continueBooking((await asked()).draft!, reply, clinic, "en");
    expect(turn.say).toBe("confirm");
    expect(turn.draft?.phone).toBe(OLD);
  });

  it.each(["new number", "I'll give a different one", "no"])("asks for a number on %s", async (reply) => {
    const turn = await continueBooking((await asked()).draft!, reply, clinic, "en");
    expect(turn.say).toBe("changePhone");
    expect(turn.draft?.phone).toBeUndefined();
    const next = await continueBooking(turn.draft!, "9123456780", clinic, "en");
    expect(next.draft?.phone).toBe("9123456780");
  });

  it("is told when that number already has too many appointments, and can give another", async () => {
    const full = { ...clinic, book: vi.fn(async () => { throw new ApiError(429, "too_many_bookings"); }) };
    const ready = await continueBooking((await asked()).draft!, "old number", full, "en");
    const turn = await continueBooking(ready.draft!, "yes", full, "en");
    expect(turn.say).toBe("tooManyBookings");
    expect(turn.draft?.phone).toBeUndefined();
    const next = await continueBooking(turn.draft!, "9123456780", full, "en");
    expect(next.say).toBe("confirm"); // same time, new number
  });

  it("takes a number said straight away", async () => {
    const turn = await continueBooking((await asked()).draft!, "9123456780", clinic, "en");
    expect(turn.draft?.phone).toBe("9123456780");
  });
});
