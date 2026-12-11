import { inPassages } from "../../src/utils/soma-summary";
import { describe, expect, it } from "vitest";
import { intentOf } from "../../src/utils/soma-intent";
import { TEST_RECORD, toRead, toShort } from "../../src/utils/soma-summary";

const summary = {
  report_id: "r", test_name: "Panel", synthetic: false, introduction: "First sentence. Second sentence.", condition_label: "Condition",
  sections: [{ heading: "Heading", meaning: "Meaning.", significance: "Significance.", limitations: "Limits.", follow_up: "Steps.",
    findings: [{ gene: "BRCA1", classification: "Pathogenic", conditions: ["Example syndrome"], condition_statement: null }] }],
  follow_up: "See your doctor.", limitations: "Lab limits.", general_guidance: "Guidance.",
};

describe("reading the approved summary aloud", () => {
  it("reads it in order, a sentence at a time, and ends by pointing to the doctor", () => {
    const read = toRead(summary);
    expect(read.slice(0, 4)).toEqual(["First sentence.", "Second sentence.", "Heading.", "Gene BRCA1: Pathogenic."]);
    expect(read).toContain("Condition: Example syndrome.");
    expect(read[read.length - 1]).toMatch(/I can book an appointment/);
  });

  it("gives a short version made only of the approved opening sentences", () => {
    expect(toShort(summary)).toEqual(["Your report lists 1 finding.", "Gene BRCA1: Pathogenic.", "Meaning.", "Significance.", "See your doctor."]);
  });

  it("says first that test data has no approval", () => {
    expect(toRead({ ...summary, synthetic: true })[0]).toBe("This is a test record.");
    expect(TEST_RECORD).toContain("No clinician has approved it.");
  });

  it.each(["What does my report say?", "Explain my report", "Read my report to me", "मेरी रिपोर्ट पढ़ दो", "मेरी रिपोर्ट का मतलब बताओ"])(
    "understands %s as asking what the report says", (question) => expect(intentOf(question)).toBe("meaning"));
});

describe("reading in passages", () => {
  const parts = ["This is a test record.", "No clinician has approved it.", "Your report lists 3 findings.", "Gene BRCA1: Pathogenic.", "x".repeat(300), "The end."];

  it("keeps every word in order, in fewer pieces", () => {
    expect(inPassages(parts).join(" ")).toBe(parts.join(" "));
    expect(inPassages(parts).length).toBeLessThan(parts.length);
  });

  it("copes with nothing to read", () => { expect(inPassages([])).toEqual([]); });
});
