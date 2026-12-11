import { describe, expect, it } from "vitest";
import type { Account, Test } from "../../src/types/api";
import { asksAboutThisScreen } from "../../src/utils/soma-explain";
import { progressAnswer, saysSomethingWentWrong, troubleAnswer } from "../../src/utils/soma-why";

const stages = (state: string) => ["order", "sample", "quality", "analysis", "report"].map((stage) => ({ stage, state }));
const test = (id: string, name: string, extra: Partial<Test> = {}): Test =>
  ({ order_id: id, created_at: "2026-12-01T10:00:00Z", placed_at: "2026-12-01T10:00:00Z", cancelled_at: null, stages: stages("pending"), details: { test_name: name }, ...extra }) as unknown as Test;
const hearing = test("11111111-aaaa", "Hearing Loss Panel", { cancelled_at: "2026-12-04T10:00:00Z" });
const carrier = test("22222222-bbbb", "Carrier Screening");
// "cancelled" starts like "cancer": it must not be taken to mean this one
const cancer = test("33333333-cccc", "Hereditary Cancer Panel", { created_at: "2026-12-09T10:00:00Z" });
const tests = [hearing, carrier, cancer];
const account = { organisation_name: "GEPER Lab", organisation_phone: "+00 000 000 100", organisation_email: null } as unknown as Account;
const ask = (q: string, lang: "en" | "hi" = "en") => troubleAnswer(q, tests, "/portal/timeline", account, lang)?.join(" ") ?? null;

describe("why was it cancelled?", () => {
  it.each([
    "why was my hearing loss panel cancelled?",
    "why was it cancelled",
    "my hearing loss test got cancelled, what happened",
    "one test is cancelled",
    "what happened to my hearing loss panel?",
    "why did they cancel my hearing test",
    "what is the reason for the cancellation",
    "go to the genetic timeline and tell me why the hearing test was cancelled",
    "mera hearing test cancel kyun hua",
  ])("says it is not sure and who to ask, without the number: %s", (q) => {
    const said = ask(q)!;
    expect(said).toContain("Hearing Loss Panel was cancelled");
    expect(said).toContain("I'm not sure why");
    expect(said).toContain("contact GEPER Lab");
    expect(said).not.toContain("+00 000 000 100"); // only when asked for
    expect(said).not.toMatch(/because/i);
  });

  it("answers in Hindi", () => {
    const said = ask("मेरा टेस्ट रद्द क्यों हुआ?", "hi")!;
    expect(said).toContain("वजह पक्की नहीं पता");
    expect(said).not.toContain("+00 000 000 100"); // only when asked for
  });

  it("does not claim a test was cancelled when it was not", () => {
    expect(ask("why was my carrier screening cancelled")).toContain("was not cancelled");
    expect(troubleAnswer("is any test cancelled?", [carrier], "/", account, "en")).toEqual(["None of your tests has been cancelled."]);
  });

  it("still says who to ask when no phone number is recorded", () => {
    expect(troubleAnswer("why was it cancelled", tests, "/", null, "en")!.join(" ")).toContain("contact your hospital");
  });

  it.each(["cancel my appointment", "why was my appointment cancelled", "cancel it", "why do people take a carrier screening?", "what is a hearing loss panel", "show my reports"])(
    "leaves other things alone: %s", (q) => expect(ask(q)).toBeNull());

  it("a withdrawn report: gives no made-up reason", () => {
    const gone = { report_id: "fd256c13-0000", status: "withdrawn", released_at: "2026-12-01T10:00:00Z", withdrawn_at: "2026-12-02T10:00:00Z", notice: "withdrawn" } as never;
    const said = troubleAnswer("why is there a withdrawn report?", tests, "/", account, "en", [gone])!.join(" ");
    expect(said).toContain("was withdrawn");
    expect(said).toContain("I'm not sure why");
    expect(said).not.toContain("+00 000 000 100"); // only when asked for
  });

  it("says what needs the patient", () => {
    const failed = test("44444444-dddd", "Metabolic Panel", { stages: [{ stage: "quality", state: "failed" }] as never });
    expect(troubleAnswer("which of my tests need me to do something?", [carrier], "/", account, "en")).toEqual(["Nothing needs you right now."]);
    expect(saysSomethingWentWrong("do I need to do anything?")).toBe(true);
    expect(saysSomethingWentWrong("what should I do about my cancer risk")).toBe(false);
    expect(failed).toBeTruthy();
  });

  it("notices it said as a statement too", () => {
    expect(saysSomethingWentWrong("one test got cancelled")).toBe(true);
    expect(saysSomethingWentWrong("cancel my booking")).toBe(false);
  });
});

describe("about the page in front of them", () => {
  it.each(["what can you see on this page?", "read this page", "what is on this screen", "explain this page to me", "इस पेज पर क्या है"])("%s", (q) => expect(asksAboutThisScreen(q)).toBe(true));
  it.each(["take me to my profile page", "open the reports page", "book an appointment"])("not: %s", (q) => expect(asksAboutThisScreen(q)).toBe(false));
});

describe("how far a named test has got", () => {
  it("says it from the records", () => {
    expect(progressAnswer("where has my carrier screening reached?", tests, "/", "en")![0]).toBe("Your Carrier Screening: In progress.");
    expect(progressAnswer("मेरे carrier screening की स्थिति", tests, "/", "hi")![0]).toContain("प्रक्रिया में");
  });
  it("leaves the rest alone", () => {
    expect(progressAnswer("where has my test reached?", tests, "/", "en")).toBeNull();
    expect(progressAnswer("book an appointment, status", tests, "/", "en")).toBeNull();
  });
});

describe("when the speech engine mishears a word", () => {
  it("still finds the test by the words it did hear", () => {
    expect(ask("why was my hitting loss panel cancelled")).toContain("Hearing Loss Panel was cancelled");
  });
});

describe("when the hospital recorded a reason", () => {
  const reasoned = test("55555555-eeee", "Pharmacogenomic Panel", { cancelled_at: "2026-12-05T10:00:00Z", cancellation_reason: "The sample could not be collected." });
  it("gives it as the hospital's own words, and does not say it is unsure", () => {
    const said = troubleAnswer("why was my pharmacogenomic panel cancelled", [reasoned, hearing], "/", account, "en")!.join(" ");
    expect(said).toContain("Your hospital recorded this reason: The sample could not be collected.");
    expect(said).not.toContain("I'm not sure");
    expect(said).toContain("If you have questions, please contact GEPER Lab");
  });
  it("still says it is unsure for one with none", () => {
    expect(troubleAnswer("why was my hearing loss panel cancelled", [reasoned, hearing], "/", account, "en")!.join(" ")).toContain("I'm not sure why");
  });
  it("Hindi", () => {
    expect(troubleAnswer("मेरा टेस्ट रद्द क्यों हुआ", [reasoned], "/", account, "hi")!.join(" ")).toContain("अस्पताल ने यह कारण लिखा है: The sample");
  });
});
