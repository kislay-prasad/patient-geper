// The sealed summary as sentences to read aloud, in the order it is written on the screen. Nothing is added to the
// approved wording except short labels, and nothing is rewritten. Each sentence is spoken by itself, so it matches a
// sentence recorded ahead (soma-summary-words.ts) and plays at once.
import type { ReportSummary } from "../types/api";
import { ABOUT_LABEL, NEXT_STEPS_LABEL, areaLine, countLine, sentences } from "./soma-summary-words";
import { line } from "./soma-words";

/**
 * The short version, said first: how many areas the summary covers, each area with the opening sentence of its
 * approved text, then the opening sentence of what to do next. Sentences are picked, never rewritten.
 */
export function toShort(summary: ReportSummary): string[] {
  const first = (text: string) => sentences(text)[0] ?? "";
  const count = summary.items.length;
  return [
    ...(count ? [countLine(count)] : []),
    ...summary.items.flatMap((i) => [areaLine(i.title), first(i.text)]),
    first(summary.next_steps),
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
    ...summary.items.flatMap((i) => [areaLine(i.title), i.text]),
    NEXT_STEPS_LABEL,
    summary.next_steps,
    ABOUT_LABEL,
    summary.limits,
  ];
  return [...parts.flatMap(sentences), line("summaryEnd", "en")];
}
