import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { continueBooking, startBooking, type Clinic } from "../../src/utils/soma-booking";

const clinic: Clinic = {
  listingId: "l1", doctors: [], firstDate: "2026-05-01", lastDate: "2027-02-09", free: false, patientName: "Test Patient", hospitalPhone: null,
  match: async (date: string, time: string) => ({ requested: `${date}T${time}`, requested_available: true, slots: [] }),
  book: async (r) => ({ reference: "MGF-1", hospital_name: "Lab", starts_at: r.starts_at, timezone: "Asia/Kolkata", sending_to_hospital: true }),
};
const asking = async () => (await startBooking("book on 1 June at 9 am", false, clinic, "en", "9884883210")).draft!;

describe("booking with everyday words", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-05-30T10:00:00")); });
  afterAll(() => { vi.useRealTimers(); });

  it("asks about the old number", async () => expect((await startBooking("book on 1 June at 9 am", false, clinic, "en", "9884883210")).say).toBe("askOldPhone"));

  it.each(["yeah use it", "yeah, go for it", "let's go with it", "yeah do it", "yeah that works", "of course", "use the same one", "sure thing", "haan chalega", "kar lo"])("'%s' keeps the old number", async (reply) => {
    const turn = await continueBooking(await asking(), reply, clinic, "en");
    expect(turn.say).toBe("confirm");
    expect(turn.draft?.phone).toBe("9884883210");
  });

  it.each(["no use a different one", "nah", "use another number", "not that one"])("'%s' asks for a new number", async (reply) => {
    const turn = await continueBooking(await asking(), reply, clinic, "en");
    expect(turn.say).toBe("changePhone");
  });

  it.each(["yeah it will work", "yeah let's go with it", "yeah do it", "go for it", "that works for me", "alright, book it", "yes please", "sounds good"])("'%s' confirms the booking", async (reply) => {
    const confirm = await continueBooking(await asking(), "yes", clinic, "en");
    const turn = await continueBooking(confirm.draft!, reply, clinic, "en");
    expect(turn.say).toBe("booked");
  });
});
