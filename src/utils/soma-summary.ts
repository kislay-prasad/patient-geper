// The approved summary as sentences to read aloud, in the order it is written on the screen. Nothing is added to the
// doctor-approved wording except short labels, and nothing is left out of what is read about a finding.
import type { ReportSummary } from "../types/api";
import { line } from "./soma-words";

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

export const TEST_RECORD = "This is a test record. No clinician has approved it.";

const findingLine = (f: ReportSummary["sections"][number]["findings"][number]) => `Gene ${f.gene || "not named"}: ${f.classification}.`;

/**
 * The short version, said first: every finding, with the opening sentence of what the doctor approved about its meaning
 * and of what it means for the patient (where the wording says what a finding does NOT show), then what to do next.
 * Sentences are picked, never rewritten.
 */
export function toShort(summary: ReportSummary): string[] {
  const first = (text: string) => sentences(text)[0] ?? "";
  const count = summary.sections.reduce((n, s) => n + s.findings.length, 0);
  return [
    ...(summary.synthetic ? sentences(TEST_RECORD) : []),
    ...(count ? [`Your report lists ${count} ${count === 1 ? "finding" : "findings"}.`] : []),
    ...summary.sections.flatMap((s) => [...s.findings.map(findingLine), first(s.meaning), first(s.significance)]),
    first(summary.follow_up),
  ].filter(Boolean);
}

/**
 * Joins short sentences into longer passages to be spoken, so the voice runs on instead of stopping after every few
 * words. The words and their order are unchanged. The first passage is kept short, so it starts soon.
 */
export function inPassages(parts: string[]): string[] {
  const passages: string[] = [];
  for (const part of parts) {
    const last = passages[passages.length - 1];
    const most = passages.length === 1 ? 90 : 220;
    if (last !== undefined && last.length + part.length < most) passages[passages.length - 1] = `${last} ${part}`;
    else passages.push(part);
  }
  return passages;
}

export function toRead(summary: ReportSummary): string[] {
  const parts = [
    ...(summary.synthetic ? [TEST_RECORD] : []),
    summary.introduction,
    ...summary.sections.flatMap((s) => [
      `${s.heading.replace(/[.:]$/, "")}.`,
      ...s.findings.map((f) => {
        const condition = f.conditions.length ? f.conditions.join(", ") : f.condition_statement;
        return `${findingLine(f)}${condition ? ` ${summary.condition_label}: ${condition.replace(/\.$/, "")}.` : ""}`;
      }),
      s.meaning,
      s.significance,
      "What this does not tell you.",
      s.limitations,
      "Next steps.",
      s.follow_up,
    ]),
    summary.follow_up,
  ];
  return [...parts.flatMap(sentences), line("summaryEnd", "en")];
}
