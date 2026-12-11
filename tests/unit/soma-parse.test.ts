import { describe, expect, it } from "vitest";
import { digitsIn, parseChoice, parseDate, parseTime, yesOrNo } from "../../src/utils/soma-parse";
import { isEcho } from "../../src/utils/vad";
import { intentOf, languageOf } from "../../src/utils/soma-intent";

const FRIDAY = new Date(2026, 11, 11);

describe("what the patient said", () => {
  it.each([
    ["tomorrow", "2026-12-12"], ["day after tomorrow", "2026-12-13"], ["on Monday please", "2026-12-14"], ["15 December", "2026-12-15"],
    ["December 15th", "2026-12-15"], ["the 20th", "2026-12-20"], ["5 January", "2027-01-05"],
    ["कल", "2026-12-12"], ["परसों", "2026-12-13"], ["सोमवार को", "2026-12-14"], ["१५ दिसंबर", "2026-12-15"], ["15 तारीख", "2026-12-15"],
  ])("date: %s", (said, date) => { expect(parseDate(said, FRIDAY)).toBe(date); });

  it("takes a bare number as a date only when asked for one", () => {
    expect(parseDate("15", FRIDAY, true)).toBe("2026-12-15");
    expect(parseDate("15", FRIDAY)).toBeNull();
  });

  it.each([
    ["10 am", "10:00"], ["10:30", "10:30"], ["at 4", "16:00"], ["4 p.m.", "16:00"], ["half past nine", "09:30"], ["ten thirty a.m.", "10:30"],
    ["सुबह 10 बजे", "10:00"], ["शाम चार बजे", "16:00"], ["दोपहर 2 बजे", "14:00"], ["साढ़े दस बजे", "10:30"],
  ])("time: %s", (said, time) => { expect(parseTime(said)).toBe(time); });

  it("does not take a date for a time", () => {
    expect(parseTime("15 December")).toBeNull();
    expect(parseTime("11", true)).toBe("11:00");
  });

  it("reads the digits of a phone number", () => {
    expect(digitsIn("98765 43210")).toBe("9876543210");
    expect(digitsIn("nine eight seven six five four three two one zero")).toBe("9876543210");
    expect(digitsIn("nine double eight four")).toBe("9884");
  });
  it("reads yes, no and a choice", () => {
    expect(["yes please", "हाँ", "जी हाँ", "okay"].map(yesOrNo)).toEqual(["yes", "yes", "yes", "yes"]);
    expect(["no", "नहीं", "do not book it"].map(yesOrNo)).toEqual(["no", "no", "no"]);
    expect(yesOrNo("maybe later")).toBeNull();
    expect([parseChoice("2", 3), parseChoice("the first one", 3), parseChoice("दूसरा", 3), parseChoice("9", 3)]).toEqual([1, 0, 1, null]);
  });

  it.each([
    "yes", "okay, book it", "okay I confirm it", "I confirm", "book it", "go ahead", "done",
    "haan kar do", "book kar do", "हाँ कर दो", "बुक कर दो", "बुक कर दीजिए", "ठीक है", "ओके बुक इट", "यस", "कन्फर्म करो", "जी हाँ बुक करदो",
  ])("agrees: %s", (said) => { expect(yesOrNo(said)).toBe("yes"); });

  it("does not take SOMA's own question as a yes", () => {
    expect(yesOrNo("Shall I book this appointment?")).toBeNull();
    expect(yesOrNo("क्या मैं यह अपॉइंटमेंट बुक कर दूँ?")).toBeNull();
    expect(yesOrNo("बुक मत करो")).toBe("no");
  });

  it("reads Hindi in English letters, and English in Hindi letters", () => {
    expect([parseDate("kal", FRIDAY), parseDate("टुमॉरो", FRIDAY), parseDate("मंडे को", FRIDAY), parseDate("somvar", FRIDAY)]).toEqual(["2026-12-12", "2026-12-12", "2026-12-14", "2026-12-14"]);
    expect([parseTime("subah das baje"), parseTime("टेन एएम"), parseTime("shaam char baje")]).toEqual(["10:00", "10:00", "16:00"]);
  });

  it("copes with how the speech engine really spells Hindi", () => {
    expect([parseChoice("तुस्रा", 2), parseDate("मनदेको", FRIDAY, true), parseTime("सुबा साडे 10 बजे"), yesOrNo("हा बुकर दो")]).toEqual([1, "2026-12-14", "10:30", "yes"]);
  });

  it.each([
    ["कल", "2026-12-12"], ["कल का कर दो", "2026-12-12"], ["कल को", "2026-12-12"],
    ["परसों", "2026-12-13"], ["परसो का कर दो", "2026-12-13"], ["पर सोग का कर्दो", "2026-12-13"], ["मुजे पर्सो आना है", "2026-12-13"],
    ["डे आफ्टर टुमॉरो", "2026-12-13"], ["दो दिन बाद", "2026-12-13"], ["3 din baad", "2026-12-14"], ["after two days", "2026-12-13"],
  ])("takes the right day from: %s", (said, date) => { expect(parseDate(said, FRIDAY, true)).toBe(date); });

  it("never invents a date from words it did not understand", () => {
    expect(["कर दो", "बुक कर दो", "अगर तो तो", "बर कर दो", "I have 2 questions"].map((s) => parseDate(s, FRIDAY, true))).toEqual(Array(5).fill(null));
  });
  // exactly what the speech engine wrote when "बुक कर दो" was said
  it.each(["बोखर्डो", "बूप कर दो", "बुक कर्दो", "बुक्कर्दो", "जी बुक्र दो", "जी बुक कर दो", "अपोईट मेंड भुक कर दो", "अपाईटमेन बुकर्दो", "बुक कर दिजीए", "बुकर दो"])(
    "books on: %s", (said) => { expect(yesOrNo(said)).toBe("yes"); });

  it("does not book on a change or on SOMA's own words", () => {
    expect(["टाइम चेंज कर दो", "कैंसल कर दो", "बदल कर दो"].map(yesOrNo)).toEqual(["no", "no", "no"]);
    expect(yesOrNo("अपॉइंटमेंट बुक कर दूँ")).toBeNull();
  });
  // what the speech engine wrote for the owner's own voice
  it("understands what was really heard", () => {
    expect(intentOf("मेरे रेपोट कहा है")).toBe("reports");
    expect(parseChoice("2. 2. 2. 2. 2.", 2)).toBe(1);
    expect([parseDate("तल आना है", FRIDAY, true), parseDate("कल्का कर्दो", FRIDAY, true)]).toEqual(["2026-12-12", "2026-12-12"]);
    expect(parseTime("सुबे तास बजे", true)).toBe("10:00");
    expect(["अगर्ड़", "तीक है"].map(yesOrNo)).toEqual(["yes", "yes"]);
  });
  it("stays in Hindi when an English word slips in", () => {
    expect(["appointment", "okay", "Monday", "book appointment", "okay book it", "appointment book kar do"].map((s) => languageOf(s, "hi"))).toEqual(Array(6).fill("hi"));
    expect(languageOf("appointment book kar do", "en")).toBe("hi");
    expect(languageOf("मुझे appointment चाहिए", "en")).toBe("hi");
    expect(languageOf("I want to book an appointment", "hi")).toBe("en");
  });

  it.each(["book appointment", "appointment book kar do", "अपॉइंटमेंट बुक कर दो", "अपोईंटमेंट", "अप्पॉइनमेंट चाहिए", "बूक करना है"])("books: %s", (said) => {
    expect(intentOf(said)).toBe("booking");
  });

  it("does not mistake a short command for SOMA's own voice", () => {
    expect(isEcho("okay book it", "Shall I book this appointment?")).toBe(false);
    expect(isEcho("अपॉइंटमेंट बुक कर दो", "क्या मैं यह अपॉइंटमेंट बुक कर दूँ?")).toBe(false);
  });
  it("tells SOMA's own voice from a short answer", () => {
    expect(isEcho("which date would you like", "Which date would you like to come?")).toBe(true);
    expect(isEcho("yes", "yes or no")).toBe(false);
  });
});
