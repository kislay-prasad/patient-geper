import { describe, expect, it } from "vitest";
import { asksTestCount, asksToExplain, countOfTests, needsWarning } from "../../src/utils/soma-explain";

describe("what SOMA may explain from the page", () => {
  it.each(["What is hearing loss panel?", "what is this test", "Why did I take this test?", "Tell me about carrier screening", "Explain this panel", "हियरिंग लॉस पैनल क्या है", "यह टेस्ट क्यों होता है"])(
    "%s", (said) => expect(asksToExplain(said)).toBe(true));

  it.each(["Why is the first report cancelled?", "how many tests in total I have taken", "Why my reports were withdrawn?", "Was my report withdrawn?", "Why is my report not available?", "why do I have two reports", "why was my test cancelled", "What is the status of this one?", "When was this test ordered?", "मेरी पहली रिपोर्ट क्यों कैंसल हुई?"])(
    "about the page: %s", (said) => expect(asksToExplain(said)).toBe(true));

  // a patient's own result, advice, and questions about SOMA are answered in SOMA's own words
  it.each(["What does my report say?", "Explain my results", "What did the lab find?", "What is my risk from this test?", "Should I take medicine?", "What are you able to help me with?", "Is there anything to worry about?", "Book an appointment", "Cancel my booking", "Can you cancel it?", "What does this report say?", "Why does my report say positive?", "Why do I have cancer?", "मेरी रिपोर्ट क्या कहती है"])(
    "not: %s", (said) => expect(asksToExplain(said)).toBe(false));

  it("needs a test to be named when the question sounds medical", () => {
    expect(asksToExplain("What is a hereditary cancer panel?", true)).toBe(true);
    expect(asksToExplain("What is cancer?", true)).toBe(false);
  });
});

describe("when SOMA says to check with a doctor", () => {
  it.each(["What is a hearing loss panel?", "what is this test", "हियरिंग लॉस पैनल क्या है"])("after: %s", (said) => expect(needsWarning(said)).toBe(true));
  it.each(["how many tests in total I have taken", "When was it ordered?", "Why is the first report cancelled?", "Why my reports were withdrawn?", "Where is my sample?"])(
    "not after: %s", (said) => expect(needsWarning(said)).toBe(false));
});

describe("counting tests", () => {
  it("is done from the list, by status", () => {
    expect(asksTestCount("how many tests in total I have taken")).toBe(true);
    expect(asksTestCount("how many reports do I have")).toBe(false);
    expect(countOfTests(["In progress", "Cancelled", "In progress"], "en")).toEqual(["You have 3 tests in total.", "2 in progress, 1 cancelled."]);
  });
});
