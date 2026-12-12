import { inPassages } from "../../src/utils/soma-summary";
import { describe, expect, it } from "vitest";
import { intentOf } from "../../src/utils/soma-intent";
import { toRead, toShort } from "../../src/utils/soma-summary";
import { SUMMARY_SPOKEN } from "../../src/utils/soma-summary-words";

const summary = {
  report_id: "r", released_at: "2026-12-12T10:00:00Z", template_version: "patient-summary/1",
  items: [
    { analysis_type: "small_variant", title: "Small changes in genes", state: "uncertain", text: "First sentence. Second sentence." },
    { analysis_type: "rna", title: "How genes are read (RNA)", state: "not_tested", text: "Not tested." },
  ],
  next_steps: "See your clinician. They will explain.", limits: "Short summary only.",
};

describe("reading the sealed summary aloud", () => {
  it("reads it in order, a sentence at a time, and ends by pointing to the doctor", () => {
    const read = toRead(summary);
    expect(read.slice(0, 5)).toEqual(["Small changes in genes.", "First sentence.", "Second sentence.", "How genes are read (RNA).", "Not tested."]);
    expect(read).toContain("Short summary only.");
    expect(read[read.length - 1]).toMatch(/I can book an appointment/);
  });

  it("gives a short version made only of the approved opening sentences", () => {
    expect(toShort(summary)).toEqual([
      "Your summary covers 2 areas of testing.", "Small changes in genes.", "First sentence.", "How genes are read (RNA).", "Not tested.", "See your clinician.",
    ]);
  });

  it("never names a gene or a classification", () => {
    expect([...toShort(summary), ...toRead(summary)].join(" ")).not.toMatch(/\bgene [A-Z0-9]{3,}|pathogenic|BRCA/i);
  });

  it.each(["What does my report say?", "Explain my report", "Read my report to me", "मेरी रिपोर्ट पढ़ दो", "मेरी रिपोर्ट का मतलब बताओ"])(
    "understands %s as asking what the report says", (question) => expect(intentOf(question)).toBe("meaning"));
});

describe("the sealed summary's sentences are recorded ahead", () => {
  // the backend's own wording (clinical/patient_summary.py, "patient-summary/1"), as it arrives
  const real = {
    report_id: "r", released_at: "2026-12-12T10:00:00Z", template_version: "patient-summary/1",
    items: [
      { analysis_type: "small_variant", title: "Small changes in genes", state: "negative",
        text: "No reportable change was found in the parts of this area that the test could examine. This does not rule out every genetic cause, because no test examines everything." },
      { analysis_type: "copy_number_variant", title: "Missing or extra pieces of DNA", state: "unavailable",
        text: "A result for this area cannot be given in this report. This is not a negative result: it means no conclusion can be drawn from this part of the testing." },
      { analysis_type: "rna", title: "How genes are read (RNA)", state: "not_tested", text: "This area was not part of the testing that was done." },
    ],
    next_steps: "Please speak with your clinician about this summary. They will explain what it means for you and what, if anything, happens next.",
    limits: "This is a short summary written in plain words. It is not your full report and it is not medical advice. If anything here worries you, please speak with your clinician.",
  };

  it("has a recording for every sentence of the short and the full read-out", () => {
    const spoken = new Set(SUMMARY_SPOKEN);
    const read = [...toShort(real), ...toRead(real).slice(0, -1)];
    expect(read.filter((s) => !spoken.has(s))).toEqual([]);
  });
});

describe("reading in passages", () => {
  const parts = ["This is a test record.", "No clinician has approved it.", "Your report lists 3 findings.", "Gene BRCA1: Pathogenic.", "x".repeat(300), "The end."];

  it("keeps every word in order, in fewer pieces", () => {
    expect(inPassages(parts).join(" ")).toBe(parts.join(" "));
    expect(inPassages(parts).length).toBeLessThan(parts.length);
  });

  it("copes with nothing to read", () => { expect(inPassages([])).toEqual([]); });
});
