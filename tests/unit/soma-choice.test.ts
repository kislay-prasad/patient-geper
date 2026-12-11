import { describe, expect, it, vi } from "vitest";
import { continueBooking, startBooking, type Clinic } from "../../src/utils/soma-booking";
import { parseChoice } from "../../src/utils/soma-parse";
import { afterWake } from "../../src/utils/soma-wake";

describe("picking from a list", () => {
  it.each(["first one", "The first one.", "1st one", "the 1st one", "number one", "one", "पहला वाला"])("takes %s as the first", (said) => expect(parseChoice(said, 2)).toBe(0));
  it.each(["second one", "The second one?", "2nd one", "The 2nd one.", "number two", "two", "the last one", "दूसरा"])("takes %s as the second", (said) => expect(parseChoice(said, 2)).toBe(1));
});

describe("choosing a doctor by number", () => {
  const clinic: Clinic = {
    listingId: "l1", firstDate: "2000-01-01", lastDate: "2999-01-01", free: false, patientName: "Test Patient", hospitalPhone: null,
    doctors: [{ doctor_id: "a", name: "Dr. Asha", hours: [] }, { doctor_id: "b", name: "Dr. Rohan", hours: [] }],
    match: vi.fn(), book: vi.fn(),
  };
  it.each([["first one", "a"], ["The 2nd one.", "b"], ["1st one", "a"]])("on %s picks that doctor and then asks the date", async (said, id) => {
    const start = await startBooking("book an appointment", false, clinic, "en");
    const turn = await continueBooking(start.draft!, said, clinic, "en");
    expect(turn.draft?.doctor?.doctor_id).toBe(id);
    expect(turn.say).toBe("askDate");
  });
});

describe("calling SOMA again", () => {
  it.each(["Hey Soma", "Hey, summary.", "Hey Summer"])("hears %s as its name", (said) => expect(afterWake(said)).toBe(""));
  it.each(["Read my summary", "Hey, summary of my report please", "summary"])("does not take %s for its name", (said) => expect(afterWake(said)).toBeNull());
});
