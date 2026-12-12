// A patient may have several reports. Before SOMA reads a summary it names the report (its test and release date),
// and when there are several it asks which one: never a guess.
import { romanise } from "./romanise";
import { parseChoice } from "./soma-parse";
import type { Lang } from "./soma-words";

export interface ReportChoice { reportId: string; name: string; released: string }

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const HINDI_MONTHS = ["जनवरी", "फ़रवरी|फरवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर|सितम्बर", "अक्टूबर|अक्तूबर", "नवंबर|नवम्बर", "दिसंबर|दिसम्बर"];
// words that do not tell one test from another
const GENERIC = new Set(["panel", "test", "testing", "screening", "genetic", "genomic", "sequencing", "analysis", "report", "gene", "full", "whole"]);

/** "12 Dec 2026" */
export const releasedOn = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]![0]!.toUpperCase()}${MONTHS[d.getMonth()]!.slice(1)} ${d.getFullYear()}`;
};

/** "Hereditary Cancer Panel report, released 12 Dec 2026" */
export const choiceLabel = (c: ReportChoice) => `${c.name}, released ${releasedOn(c.released)}`;

/** Said before a summary is read: which report it is. */
export const namesReport = (c: ReportChoice, lang: Lang) =>
  lang === "hi" ? `यह आपकी ${c.name} रिपोर्ट के बारे में है, जो ${releasedOn(c.released)} को जारी हुई।` : `This is about your ${c.name} report, released ${releasedOn(c.released)}.`;

/** The question when there are several, and one line per report. */
export const askWhich = (choices: ReportChoice[], lang: Lang): [string, string[]] => [
  lang === "hi" ? `आपकी ${choices.length} रिपोर्ट हैं। आप किसके बारे में सुनना चाहेंगे?` : `You have ${choices.length} reports. Which one would you like?`,
  choices.map((c, n) => `${n + 1}. ${choiceLabel(c)}.`),
];

/**
 * Which report the patient picked: by number or position ("2", "the second one"), by the test's name ("the cancer
 * one"), or by its release date ("the one from 12 December"). Null when it is not clear: then SOMA asks again.
 */
export function pickReport(text: string, choices: ReportChoice[]): ReportChoice | null {
  const said = `${text} ${/[ऄ-ह]/.test(text) ? romanise(text) : ""}`.toLowerCase().replace(/\bcancel\w*/g, " ");
  // by name: the one whose distinctive words are said most; a tie is not a choice
  const scores = choices.map((c) => c.name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !GENERIC.has(w))
    .filter((w) => new RegExp(`\\b${w.slice(0, 5)}`).test(said)).length);
  const most = Math.max(0, ...scores);
  if (most > 0 && scores.filter((s) => s === most).length === 1) return choices[scores.indexOf(most)]!;
  // by date: the day and the month, both said
  const byDate = choices.filter((c) => {
    const d = new Date(c.released);
    const day = new RegExp(`(^|\\D)${d.getDate()}(st|nd|rd|th)?(\\D|$)`).test(said);
    const month = new RegExp(`\\b${MONTHS[d.getMonth()]}|${HINDI_MONTHS[d.getMonth()]}`).test(said);
    return day && month;
  });
  if (byDate.length === 1) return byDate[0]!;
  // by number, when no date was said (a date's day is not a list number)
  if (!MONTHS.some((m) => new RegExp(`\\b${m}`).test(said))) {
    const n = parseChoice(text, choices.length);
    if (n !== null) return choices[n]!;
  }
  return null;
}
