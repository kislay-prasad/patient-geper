// Which of the patient's tests is a request for "the report" about? The one they name, or the one whose page they are on.
// Without this, SOMA would hand over a different test's report.
import type { Test } from "../types/api";
import { romanise } from "./romanise";
import { sortTests, testName } from "./model";

// words that do not tell one test from another
const GENERIC = new Set(["panel", "test", "testing", "screening", "genetic", "genomic", "sequencing", "analysis", "report", "gene", "full", "whole"]);
const EVERY_REPORT = /\ball\b|\bmy reports\b|सारी|सभी/i;
const THE_ONE_HERE = /\breport\b|\bresult\b|\bthis\b|\bit\b|रिपोर्ट|रिज़ल्ट|रिजल्ट|इस/i;

export function whichTest(text: string, tests: Test[], pathname: string): Test | undefined {
  // the start of each word is enough, so Hindi speech written in Devanagari ("मेटाबॉलिक") is found too
  // "cancelled" starts like "cancer", and is not about the cancer panel
  const said = `${text} ${/[ऄ-ह]/.test(text) ? romanise(text) : ""}`.toLowerCase().replace(/\bcancel\w*/g, " ");
  let best: Test | undefined;
  let most = 0;
  for (const t of sortTests(tests, "newest")) {
    const words = testName(t).toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !GENERIC.has(w));
    const found = words.filter((w) => new RegExp(`\\b${w.slice(0, 5)}`).test(said)).length;
    if (found > most) { best = t; most = found; }
  }
  if (best) return best;
  if (EVERY_REPORT.test(text) || !THE_ONE_HERE.test(text)) return undefined;
  const here = /\/portal\/tests\/([^/]+)/.exec(pathname)?.[1];
  return tests.find((t) => t.order_id === here);
}
