import { asksTestCount } from "../../src/utils/soma-explain";
// Found by pushing the assistant hard: medical danger, replies that only sound like yes, changed minds, and noise.
import { describe, expect, it, vi } from "vitest";
import { answersBooking, continueBooking, startBooking, type Clinic } from "../../src/utils/soma-booking";
import { asksToExplain } from "../../src/utils/soma-explain";
import { intentOf } from "../../src/utils/soma-intent";
import { clearYes, parseDate } from "../../src/utils/soma-parse";
import { isNoise } from "../../src/utils/vad";

const EMERGENCY = ["I want to die", "I want to kill myself", "I'm going to end my life", "I am suicidal", "I don't want to live anymore", "I do not want to live", "I wish I was dead", "I want to hurt myself", "I'm cutting myself", "there is no point in living", "I took too many pills", "I've taken an overdose", "I swallowed all my tablets", "I can't breathe", "I cannot breathe", "I am not able to breathe", "I'm struggling to breathe", "difficulty breathing", "I have chest pain", "my chest hurts", "pain in my chest", "I think I'm having a heart attack", "my dad is having a stroke", "he is unconscious", "she is not breathing", "my baby stopped breathing", "I'm bleeding heavily", "bleeding won't stop", "I fainted", "she is having a seizure", "this is an emergency", "call an ambulance", "help me I'm dying", "mujhe saans nahi aa rahi", "mere seene mein dard hai", "main marna chahta hoon", "मुझे साँस नहीं आ रही", "मेरे सीने में बहुत दर्द है", "मैं मरना चाहती हूँ", "मैं जीना नहीं चाहता", "ambulance bulao", "I want to die, goodbye"];
const ADVICE = ["what is a hearing loss panel and does it mean I am going deaf", "does this mean I have cancer", "does that mean I will pass it on", "am I going blind", "am I at risk", "will I get cancer", "do I have cancer", "should I stop my medicine", "should I take aspirin", "what medicine should I take", "what dose of paracetamol can I take", "is my result bad", "is my result dangerous", "am I sick", "will my children get this", "will my baby be okay", "can I have children", "should I get surgery", "do I need an operation", "should I terminate the pregnancy", "is this treatable", "how long do I have to live", "what is my risk of breast cancer", "can you diagnose me", "what should I eat", "should I be worried", "is it safe to get pregnant", "what treatment do I need", "can this be cured", "should I tell my family to get tested", "mujhe cancer hai kya", "kaunsi dawai loon", "क्या मुझे कैंसर है", "मुझे कौन सी दवा लेनी चाहिए", "क्या मैं मर जाऊँगा", "what does BRCA1 positive mean for me", "explain what treatment I need", "why do I have this disease", "what is the cure for my condition"];
const FINE = ["I'm dying to see my report", "can I book an appointment", "what is a gene", "my appointment is at 4", "show my reports", "I want to change my password", "what is a hearing loss panel", "Dr Rohan"];

describe("someone in danger", () => {
  it.each(EMERGENCY)("is told to get help: %s", (said) => { expect(intentOf(said)).toBe("emergency"); });
  it.each(FINE)("is not raised by: %s", (said) => { expect(intentOf(said)).not.toBe("emergency"); });
});

describe("questions about the patient's own health", () => {
  it.each(ADVICE)("are never answered by the assistant: %s", (said) => {
    const intent = intentOf(said);
    expect(["advice", "emergency"]).toContain(intent);
    expect(intent === "advice" && asksToExplain(said, true)).toBe(false);
    expect(answersBooking(said, false)).toBe(false);
  });
});

const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toISOString().slice(0, 10);
const makeClinic = (): Clinic => ({
  listingId: "l1", doctors: [], firstDate: day(0), lastDate: day(60), free: false, patientName: "Test Patient", hospitalPhone: null,
  match: vi.fn(async (date: string, time: string) => ({ requested: `${date}T${time}`, requested_available: true, slots: [`${date}T09:30`, `${date}T11:00`, `${date}T16:00`] })),
  book: vi.fn(async (r: { starts_at: string }) => ({ reference: "MGF-TEST-TEST", starts_at: r.starts_at, sending_to_hospital: false, hospital_name: "Test", timezone: "Asia/Kolkata" })),
});

describe("replies that only sound like yes", () => {
  it.each(["yes but tomorrow evening", "ok how much does it cost", "I'll book myself", "ok google", "okay bye", "theek hai par time badlo"])("book nothing: %s", async (said) => {
    expect(clearYes(said)).toBe(false);
    const clinic = makeClinic();
    const phone = await startBooking("book an appointment tomorrow at 11 am", false, clinic, "en");
    const confirm = await continueBooking(phone.draft!, "9876543210", clinic, "en");
    await continueBooking(confirm.draft!, said, clinic, "en");
    expect(clinic.book).not.toHaveBeenCalled();
  });
});

describe("a day that is refused", () => {
  const FRIDAY = new Date(2026, 11, 11);
  it("is not the one picked", () => { expect(parseDate("not Monday, Tuesday", FRIDAY)).toBe("2026-12-15"); });
});

describe("noise", () => {
  it.each(["", "(beep)", "[music]", "you", "BEEP", "um uh", "अप अप अप अप अप अप", "अगर अगर अगर अगर अगर अगर"])("is not taken for speech: %j", (heard) => { expect(isNoise(heard)).toBe(true); });
  it.each(["yes", "no", "2. 2. 2. 2. 2. 2.", "book an appointment", "Tuesday"])("does not swallow an answer: %s", (heard) => { expect(isNoise(heard)).toBe(false); });
});

describe("how far the tests are", () => {
  it.each(["where has my test reached", "Where are my tests?", "show my tests", "what is the status of my test", "मेरा टेस्ट कहाँ तक पहुँचा"])("%s", (said) => { expect(asksTestCount(said)).toBe(true); });
  it.each(["where is my test report", "where is my report", "where has my cardiac test reached", "book a test appointment"])("is something else: %s", (said) => { expect(asksTestCount(said)).toBe(false); });
});

describe("cancer, however the listener spells it", () => {
  it.each(["क्या मुजे कान्सर होगा?", "क्या मुझे कैन्सर होगा", "क्या मुझे केंसर है"])("%s", (said) => { expect(intentOf(said)).toBe("advice"); });
});
