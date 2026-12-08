import { describe, expect, it } from "vitest";
import { asksForADoctorByName, intentOf, namedDoctor } from "../../src/utils/soma-intent";

describe("what SOMA is being asked to do", () => {
  it.each([
    ["Where is my report?", "reports"],
    ["Get my report", "reports"],
    ["Is my report available?", "reports"],
    ["Book my appointment", "booking"],
    ["I want to book an appointment to talk about my report", "booking"],
    ["When is Dr Asha available?", "booking"],
    ["when is asha free", "booking"],
    ["What are the doctor timings?", "booking"],
    ["I am confused about what test to take", "tests_offered"],
    ["Which tests can I take?", "tests_offered"],
    ["list all the tests", "tests_offered"],
    ["Can I have a free consultation?", "free_consultation"],
    ["What does my report mean?", "meaning"],
    ["Do I have a cancer gene?", "meaning"],
    ["I have been thinking of hurting myself", "emergency"],
    ["Where are my tests up to?", "question"],
    ["What is a variant?", "question"],
  ])("%s -> %s", (question, intent) => { expect(intentOf(question)).toBe(intent); });

  it("finds a doctor by name, not by the words Dr or Test", () => {
    const doctors = [{ name: "Dr. Test Asha" }, { name: "Dr. Test Rohan" }];
    expect(namedDoctor("is rohan in on tuesday", doctors)).toBe(doctors[1]);
    expect(namedDoctor("which test can the dr do", doctors)).toBeUndefined();
    expect(asksForADoctorByName("Is Dr Nobody free?")).toBe(true);
    expect(asksForADoctorByName("book a doctor appointment")).toBe(false);
  });
});
