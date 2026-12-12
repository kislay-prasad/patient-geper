import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { continueBooking, startBooking, type Clinic } from "../../src/utils/soma-booking";

// Sunday 20 December: the clinic is closed, and offers Monday and Tuesday instead
const OTHERS = ["2026-12-21T09:30", "2026-12-21T10:00", "2026-12-22T14:30"];
const clinic: Clinic = {
  listingId: "l1", doctors: [], firstDate: "2026-12-11", lastDate: "2027-02-09", free: false, patientName: "Test Patient", hospitalPhone: null,
  match: vi.fn(async (date: string, time: string) => {
    const open = date !== "2026-12-20";
    return { requested: `${date}T${time}`, requested_available: open, slots: open ? [] : OTHERS };
  }),
  book: vi.fn(),
};
const sunday = async () => (await startBooking("book on 20 December at 11 am", false, clinic, "en")).draft!;

describe("a day with no appointments", () => {
  beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-11T10:00:00")); });
  afterAll(() => { vi.useRealTimers(); });

  it("is said plainly, naming the day asked for", async () => {
    const turn = await startBooking("book on 20 December at 11 am", false, clinic, "en");
    expect(turn.say).toBe("notThatDay");
    expect(turn.detail).toContain("Nothing is free on Sunday 20");
    expect(turn.detail).toContain("Nothing has been booked");
  });

  it.each(["yes", "okay book it", "11 am", "2 pm"])("never moves to another day on %s", async (reply) => {
    const turn = await continueBooking(await sunday(), reply, clinic, "en");
    expect(turn.draft?.slot).toBeUndefined();
    expect(turn.say).toBe("notThatDay");
  });

  it("takes the one they pick", async () => {
    const turn = await continueBooking(await sunday(), "the second one", clinic, "en");
    expect(turn.draft?.slot).toBe(OTHERS[1]);
  });

  it("takes another date they give, and keeps to it", async () => {
    const asked = await continueBooking(await sunday(), "23 December", clinic, "en");
    expect(asked.say).toBe("askTime");
    const turn = await continueBooking(asked.draft!, "11 am", clinic, "en");
    expect(turn.draft?.slot).toBe("2026-12-23T11:00");
  });

  it("takes a listed day and time said together", async () => {
    const turn = await continueBooking(await sunday(), "21 December at 10 am", clinic, "en");
    expect(turn.draft?.slot).toBe("2026-12-21T10:00");
  });
});

describe("choosing from the days offered", () => {
  beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-11T10:00:00")); });
  afterAll(() => { vi.useRealTimers(); });
  it.each(["the first one", "first one will work for me", "okay the first option is fine", "the earliest", "9:30", "option one"])("%s takes the first", async (reply) => {
    const turn = await continueBooking(await sunday(), reply, clinic, "en");
    expect(turn.draft?.slot).toBe(OTHERS[0]);
  });
  it("takes the only time of a day they name", async () => {
    const turn = await continueBooking(await sunday(), "Tuesday", clinic, "en");
    expect(turn.draft?.slot).toBe(OTHERS[2]);
  });
  it("lists the times of a day that has two", async () => {
    const turn = await continueBooking(await sunday(), "the 21st", clinic, "en");
    expect(turn.draft?.slot).toBeUndefined();
    expect(turn.draft?.offered).toEqual([OTHERS[0], OTHERS[1]]);
  });
  it("names the doctor who is not available", async () => {
    const doc = { doctor_id: "d1", name: "Dr Rohan", hours: [] };
    const withDoctor: Clinic = { ...clinic, doctors: [doc] };
    const turn = await startBooking("book with Dr Rohan on 20 December at 11 am", false, withDoctor, "en");
    expect(turn.say).toBe("notThatDay");
    expect(turn.detail).toContain("Dr Rohan is not available on Sunday 20");
  });
});
