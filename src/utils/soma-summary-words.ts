// Every sentence SOMA can say when it reads a sealed report summary (GEPER option B1). The backend builds a summary
// only from a closed set of fixed sentences (clinical/patient_summary.py, template "patient-summary/1"), so each one
// can be recorded ahead in Ved's and Ira's voices and played at once. A summary whose wording is not in this list is
// still read: its voice is just made live, which is slower.

/** Splits text into the sentences that are spoken one at a time. */
export const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

/** An area's title as it is said: "Small changes in genes." */
export const areaLine = (title: string) => `${title.replace(/[.:]$/, "")}.`;

export const countLine = (count: number) => `Your summary covers ${count} ${count === 1 ? "area" : "areas"} of testing.`;

export const NEXT_STEPS_LABEL = "Next steps.";
export const ABOUT_LABEL = "About this summary.";

// a copy of the backend's closed set, template "patient-summary/1"
const TITLES = [
  "Small changes in genes",
  "Missing or extra pieces of DNA",
  "Rearranged pieces of DNA",
  "DNA in the cell's energy centres (mitochondria)",
  "Repeated stretches of DNA",
  "How genes are read (RNA)",
  "Chemical tags on DNA (methylation)",
  "Long stretches of matching DNA",
  "Extra or missing whole chromosomes",
];
const TEXTS = [
  "The laboratory found a genetic change in this area that is considered to be, or likely to be, linked to a health condition. Your clinician will explain what it means for you.",
  "The laboratory found a genetic change in this area, but there is not enough evidence yet to say whether it affects health. An uncertain result is not a positive result and not a negative result.",
  "No reportable change was found in the parts of this area that the test could examine. This does not rule out every genetic cause, because no test examines everything.",
  "A result for this area cannot be given in this report. This is not a negative result: it means no conclusion can be drawn from this part of the testing.",
  "This area was not part of the testing that was done.",
  "Please speak with your clinician about this summary. They will explain what it means for you and what, if anything, happens next.",
  "This is a short summary written in plain words. It is not your full report and it is not medical advice. If anything here worries you, please speak with your clinician.",
];

/** Every sentence of a summary read-out, for recording ahead (scripts/record-soma-voice.py). English only. */
export const SUMMARY_SPOKEN: string[] = [
  ...TITLES.map((_, n) => countLine(n + 1)),
  ...TITLES.map(areaLine),
  ...TEXTS.flatMap(sentences),
  NEXT_STEPS_LABEL,
  ABOUT_LABEL,
];
