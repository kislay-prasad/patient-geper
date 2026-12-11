// One test for each bug found when the whole assistant was checked.
import { describe, expect, it, vi } from "vitest";
import { continueBooking, startBooking, type Clinic } from "../../src/utils/soma-booking";
import { saysGoodbye } from "../../src/utils/soma-goodbye";
import { intentOf, languageOf, namedDoctor } from "../../src/utils/soma-intent";
import { digitsIn, parseChoice, parseDate, parseTime, periodOfDay, yesOrNo } from "../../src/utils/soma-parse";

const FRIDAY = new Date(2026, 11, 11);
const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toISOString().slice(0, 10);
const makeClinic = (): Clinic => ({
  listingId: "l1", doctors: [], firstDate: day(0), lastDate: day(60), free: false, patientName: "Test Patient", hospitalPhone: null,
  match: vi.fn(async (date: string, time: string) => ({ requested: `${date}T${time}`, requested_available: true, slots: [`${date}T09:30`, `${date}T11:00`, `${date}T16:00`] })),
  book: vi.fn(async (r: { starts_at: string }) => ({ reference: "MGF-TEST-TEST", starts_at: r.starts_at, sending_to_hospital: false, hospital_name: "Test", timezone: "Asia/Kolkata" })),
});
const atConfirm = async (clinic: Clinic) => {
  const phone = await startBooking("book an appointment tomorrow at 11 am", false, clinic, "en");
  return (await continueBooking(phone.draft!, "9876543210", clinic, "en")).draft!;
};

describe("nothing is booked without a clear yes", () => {
  it.each(["okay wait", "ok hold on", "book it later", "is that the right number", "hmm ok let me check", "one minute"])("waits on: %s", async (said) => {
    const clinic = makeClinic();
    const turn = await continueBooking(await atConfirm(clinic), said, clinic, "en");
    expect(clinic.book).not.toHaveBeenCalled();
    expect(turn.say).toBe("confirm");
  });

  it.each(["yes", "no problem, book it", "yes, no problem", "okay book it"])("books on: %s", async (said) => {
    const clinic = makeClinic();
    expect(yesOrNo(said)).toBe("yes");
    expect((await continueBooking(await atConfirm(clinic), said, clinic, "en")).say).toBe("booked");
  });
});

describe("stopping a booking", () => {
  const doctors = [{ doctor_id: "a", name: "Dr. Asha" }, { doctor_id: "r", name: "Dr. Rohan" }] as Clinic["doctors"];
  const asked = async () => {
    const clinic = { ...makeClinic(), doctors };
    return { clinic, draft: (await startBooking("book an appointment", false, clinic, "en")).draft! };
  };
  it.each(["stop", "please stop", "stop booking", "cancel", "never mind"])("stops on: %s", async (said) => {
    const { clinic, draft } = await asked();
    expect((await continueBooking(draft, said, clinic, "en")).say).toBe("cancelled");
  });
  it("keeps a day and time said at the doctor question, and still asks which doctor", async () => {
    const { clinic, draft } = await asked();
    const turn = await continueBooking(draft, "Tuesday at 2pm", clinic, "en");
    expect(turn.draft?.doctor).toBeUndefined();
    expect(turn.draft?.step).toBe("doctor");
    expect(turn.draft?.time).toBe("14:00");
  });
  it("takes the doctor from a misheard 'Stop the Rohan'", async () => {
    const { clinic, draft } = await asked();
    expect((await continueBooking(draft, "Stop the Rohan.", clinic, "en")).draft?.doctor?.doctor_id).toBe("r");
  });
});

describe("what is being asked", () => {
  it.each(["cancel my appointment", "reschedule my appointment", "can I move my booking", "मेरा अपॉइंटमेंट रद्द करना है"])("does not start a new booking: %s", (said) => {
    expect(intentOf(said)).toBe("change_booking");
  });
  it.each([
    ["I don't want to book", "no_booking"], ["I want to talk to a human", "human"], ["help", "help"],
    ["what time do you open?", "hours"], ["what are your opening hours", "hours"], ["book an appointment", "booking"], ["why was my appointment cancelled", "recall"],
  ])("%s", (said, intent) => {
    if (intent === "recall") expect(intentOf(said)).not.toBe("change_booking");
    else expect(intentOf(said)).toBe(intent);
  });
});

describe("goodbye", () => {
  it.each(["can I see you tomorrow", "see you on Monday", "I want to see you"])("is not heard in: %s", (said) => { expect(saysGoodbye(said)).toBe(false); });
});

describe("dates and times people really say", () => {
  it.each([
    ["twenty one December", "2026-12-21"], ["twenty third December", "2026-12-23"], ["fifteenth December", "2026-12-15"], ["sixteen December", "2026-12-16"],
    ["December the first", "2027-12-01"], ["next week", "2026-12-18"], ["17/12", "2026-12-17"], ["the twentieth", "2026-12-20"],
  ])("date: %s", (said, date) => { expect(parseDate(said, FRIDAY)).toBe(date); });

  it.each([["quarter past four", "16:15"], ["quarter to five", "16:45"], ["four forty five pm", "16:45"], ["quarter to ten", "09:45"]])("time: %s", (said, time) => {
    expect(parseTime(said)).toBe(time);
  });
  it("takes four forty five when asked for the time", () => { expect(parseTime("four forty five", true)).toBe("16:45"); });

  it("knows the parts of the day", () => {
    expect(["morning", "in the evening", "tomorrow afternoon", "good morning"].map(periodOfDay)).toEqual(["morning", "evening", "afternoon", null]);
  });

  it.each([["morning", ["09:30", "11:00"]], ["evening", ["16:00"]]])("offers the free times in the %s", async (said, times) => {
    const clinic = makeClinic();
    const asked = await startBooking("book an appointment tomorrow", false, clinic, "en");
    const turn = await continueBooking(asked.draft!, said, clinic, "en");
    expect(turn.say).toBe("freeThen");
    expect(turn.draft?.offered?.map((s) => s.split("T")[1])).toEqual(times);
  });
});

describe("phone numbers", () => {
  it("starts again when the number is said from the beginning", async () => {
    const clinic = makeClinic();
    const asked = await startBooking("book an appointment tomorrow at 11 am", false, clinic, "en");
    const part = await continueBooking(asked.draft!, "98765", clinic, "en");
    const again = await continueBooking(part.draft!, "98765 4321", clinic, "en");
    expect(again.draft?.part).toBe("987654321");
    expect((await continueBooking(again.draft!, "0", clinic, "en")).draft?.phone).toBe("9876543210");
  });
  it("does not take 'one second' for a digit", async () => {
    const clinic = makeClinic();
    const asked = await startBooking("book an appointment tomorrow at 11 am", false, clinic, "en");
    expect((await continueBooking(asked.draft!, "one second", clinic, "en")).draft?.part).toBeUndefined();
    expect(digitsIn("one two three")).toBe("123");
  });
  it("says it only got part of a short new number", async () => {
    const clinic = makeClinic();
    const asked = await startBooking("book an appointment tomorrow at 11 am", false, clinic, "en", "9876543210");
    expect((await continueBooking(asked.draft!, "12345", clinic, "en")).say).toBe("askPhoneMore");
  });
});

describe("choosing", () => {
  it("asks which, when two doctors share a surname", () => {
    const doctors = [{ name: "Dr. Asha Rao" }, { name: "Dr. Vik Rao" }];
    expect(namedDoctor("Doctor Rao", doctors)).toBeUndefined();
    expect(namedDoctor("Doctor Vik Rao", doctors)?.name).toBe("Dr. Vik Rao");
  });
  it("reads the tenth button", () => { expect(parseChoice("number 10", 12)).toBe(9); });
});

describe("language", () => {
  it.each(["दाखे रोहान", "वो तो बज़ा", "नो दाएंक्यो, पार्य"])("stays English on speech wrongly written as Hindi: %s", (said) => {
    expect(languageOf(said, "en")).toBe("en");
  });
  it.each(["मुझे अपॉइंटमेंट चाहिए", "कल का कर दो", "आप कैसे हैं"])("still changes to real Hindi: %s", (said) => {
    expect(languageOf(said, "en")).toBe("hi");
  });
});

describe("English after Hindi", () => {
  it.each(["why did my metabolic test fail", "is any report withdrawn?", "was my test cancelled"])("a whole English question is answered in English: %s", (q) => expect(languageOf(q, "hi")).toBe("en"));
  it("a Hindi one with an English word is not", () => expect(languageOf("मेरा test कैसा है", "hi")).toBe("hi"));
});
