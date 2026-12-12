import { describe, expect, it } from "vitest";
import { askWhich, choiceLabel, namesReport, pickReport, type ReportChoice } from "../../src/utils/soma-pick-report";
import { intentOf } from "../../src/utils/soma-intent";

const choices: ReportChoice[] = [
  { reportId: "a", name: "Hereditary Cancer Panel", released: "2026-12-12T10:00:00Z" },
  { reportId: "b", name: "Hearing Loss Panel", released: "2026-11-03T10:00:00Z" },
  { reportId: "c", name: "Cardiac Gene Panel", released: "2026-10-21T10:00:00Z" },
];
const id = (text: string) => pickReport(text, choices)?.reportId ?? null;

describe("which report the patient means", () => {
  it.each([["2", "b"], ["number 3", "c"], ["the first one", "a"], ["दूसरा", "b"], ["the last one", "c"]])("by its place in the list: %s", (text, want) => expect(id(text)).toBe(want));

  it.each([["the cancer one", "a"], ["hearing loss", "b"], ["cardiac please", "c"]])("by its test: %s", (text, want) => expect(id(text)).toBe(want));

  it.each([["the one from 3 November", "b"], ["21st Oct", "c"], ["12 december", "a"]])("by its date: %s", (text, want) => expect(id(text)).toBe(want));

  it.each(["yes", "the report", "panel", "the one from 5 May", "what?"])("never guesses: %s", (text) => expect(id(text)).toBeNull());

  it("names a report by its test and release date, and lists them all when asking", () => {
    expect(choiceLabel(choices[0]!)).toBe("Hereditary Cancer Panel, released 12 Dec 2026");
    expect(namesReport(choices[1]!, "en")).toBe("This is about your Hearing Loss Panel report, released 3 Nov 2026.");
    expect(askWhich(choices, "en")).toEqual(["You have 3 reports. Which one would you like?", [
      "1. Hereditary Cancer Panel, released 12 Dec 2026.", "2. Hearing Loss Panel, released 3 Nov 2026.", "3. Cardiac Gene Panel, released 21 Oct 2026."]]);
  });
});

describe("asking for a report's summary", () => {
  it.each(["get me summary of this report", "summarise my report", "summarize this report", "explain this report", "give me the summary", "read my report"])(
    "%s is asking what it says, not to open it", (text) => expect(intentOf(text)).toBe("meaning"));

  it.each(["show my report", "download my report", "where is my report", "open my reports"])("%s still opens it", (text) => expect(intentOf(text)).toBe("reports"));
});
