import { beforeEach, describe, expect, it, vi } from "vitest";
import { answersBooking, continueBooking, startBooking, type Clinic } from "../../src/utils/soma-booking";
import { languageAsked } from "../../src/utils/soma-intent";

// on Monday 14 December Asha is free in the morning and Rohan in the afternoon
const clinic: Clinic = {
  listingId: "l1", firstDate: "2026-12-11", lastDate: "2027-02-09", free: false, patientName: "Test Patient", hospitalPhone: null,
  doctors: [{ doctor_id: "a", name: "Dr. Asha", hours: [] }, { doctor_id: "b", name: "Dr. Rohan", hours: [] }],
  match: vi.fn(async (date: string, time: string, doctor?: string) => {
    const free = date === "2026-12-14" ? (doctor === "a" ? "10:00" : "15:00") : null;
    return { requested: `${date}T${time}`, requested_available: free === time, slots: free ? [`${date}T${free}`] : [`2026-12-14T${doctor === "a" ? "10:00" : "15:00"}`] };
  }),
  book: vi.fn(),
};

describe("anyone who is free", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-13T10:00:00")); });

  it.each([
    "Book tomorrow at 3 pm, who's anyone free?",
    "book an appointment tomorrow at 3 pm with whoever is available",
    "Book tomorrow at 3 pm, any doctor",
  ])("finds the doctor free then: %s", async (said) => {
    const turn = await startBooking(said, false, clinic, "en");
    expect(turn.say).toBe("askPhone");
    expect(turn.draft?.doctor?.doctor_id).toBe("b");
    expect(turn.draft?.slot).toBe("2026-12-14T15:00");
  });

  it.each(["anyone", "Who is free?", "any one who is free", "any", "कोई भी"])("does not ask for a doctor again after %s", async (reply) => {
    const start = await startBooking("book an appointment tomorrow at 10 am", false, clinic, "en");
    expect(start.say).toBe("askDoctor");
    const turn = await continueBooking(start.draft!, reply, clinic, "en");
    expect(turn.draft?.doctor?.doctor_id).toBe("a");
    expect(turn.say).toBe("askPhone");
  });

  it.each([
    "which doctor is available on December 14",
    "Whichever doctor is available on 14 December, book it",
    "14 December I am free. Whichever doctor is available, just book for me",
    "which doctors are free tomorrow",
    "book tomorrow, who is free?",
  ])("shows who is free and when, then asks which time: %s", async (said) => {
    const turn = await startBooking(said, false, clinic, "en");
    expect(turn.say).toBe("whoIsFree");
    expect(turn.detail).toContain("Dr. Asha is available at:\n1. 10:00");
    expect(turn.detail).toContain("Dr. Rohan is available at:\n2. 15:00");
  });

  it.each([["3 pm", "b"], ["the first one", "a"], ["I want to book the 3 pm time", "b"], ["second one", "b"]])("books the doctor whose time they pick: %s", async (reply, id) => {
    const start = await startBooking("which doctor is available tomorrow", false, clinic, "en");
    const turn = await continueBooking(start.draft!, reply, clinic, "en");
    expect(turn.draft?.doctor?.doctor_id).toBe(id);
    expect(turn.say).toBe("askPhone");
  });

  it("offers both doctors' times when nobody is free then, and books the right one", async () => {
    const start = await startBooking("book tomorrow at 12 pm with anyone", false, clinic, "en");
    expect(start.say).toBe("notFree");
    const turn = await continueBooking(start.draft!, "the second one", clinic, "en");
    expect(turn.draft?.slot).toBe("2026-12-14T15:00");
    expect(turn.draft?.doctor?.doctor_id).toBe("b");
  });
});

describe("a reply about the appointment", () => {
  it.each(["I want to book this timing", "What about this time, I want to book it", "book this one", "2 pm", "the second one", "December 16"])("stays with the booking: %s", (said) => expect(answersBooking(said, true)).toBe(true));
  it.each(["Why did my sample fail the quality check?", "What is a hearing loss panel?", "Take me to settings"])("leaves other questions alone: %s", (said) => expect(answersBooking(said, true)).toBe(false));
});

describe("choosing the language", () => {
  it.each(["I want to speak in English", "Speak in English please", "Can you talk in English?", "English", "English please", "इंग्लिश में बोलो", "अंग्रेजी में बात करो", "Hindi mat bolo, English bolo", "Don't speak in Hindi"])("goes to English on %s", (said) => expect(languageAsked(said)).toBe("en"));
  it.each(["Speak in Hindi", "Hindi please", "हिंदी में बोलिए"])("goes to Hindi on %s", (said) => expect(languageAsked(said)).toBe("hi"));
  it.each(["Book an appointment", "मुझे अपॉइंटमेंट चाहिए"])("is not asked for by %s", (said) => expect(languageAsked(said)).toBeNull());
});
