// "Why was my hearing loss panel cancelled?", "my sample failed, what happened?"
//
// Answered from the records, never by the model: asked why with no reason written, a small model makes one up. The
// portal holds NO reason for a cancellation or a failed quality check, so SOMA says it is not sure and who to ask.
import type { Account, Report, Test } from "../types/api";
import { formatDate, shortRef } from "./format";
import { isStanding, isWithdrawn, newestFirst, sortTests, testName, testStatus } from "./model";
import type { Lang } from "./soma-words";
import { whichTest } from "./soma-which-test";
import { STATUS_HINDI } from "./soma-explain";

// "where has my carrier screening reached?", "status of my hearing test"
const PROGRESS = /\bwhere\b.{0,30}\b(reached|up to|at|stuck)\b|\b(status|progress|stage|update|how far)\b|कहाँ तक|कहां तक|स्थिति|\bkahan tak\b/i;

/** How far a test the patient names has got: from the records, in a sentence or two. Null when no test is named. */
export function progressAnswer(text: string, tests: Test[], pathname: string, lang: Lang): string[] | null {
  if (!PROGRESS.test(text) || BOOKING.test(text)) return null;
  const test = whichTest(text, tests, pathname);
  if (!test) return null;
  const status = testStatus(test);
  return lang === "hi" ? [`आपके ${testName(test)} की स्थिति: ${STATUS_HINDI[status.label] ?? status.label}।`] : [`Your ${testName(test)}: ${status.label}.`, status.description];
}

const CANCELLED = /\bcancell?ed\b|\bcancellation\b|\bwhy\b.{0,40}\bcancel\b|\bcancel (kyu|kyun|kyon|ho|hua|hui|kar diya)|\b(kyu|kyun|kyon)\b.{0,30}\bcancel|रद्द|(कैंसल|कैन्सल|कैंसिल) (क्यों|क्यूं|हो|हुआ|हुई|कर दिया)|(क्यों|क्यूं).{0,30}(कैंसल|कैन्सल|कैंसिल)/i;
const FAILED = /quality check|did(n'?t| not) pass|\b(sample|test)\b.{0,25}\b(failed|fail|rejected)\b|\b(failed|rejected)\b.{0,25}\b(sample|test)\b|सैंपल.{0,20}(फेल|खराब|रिजेक्ट)|(फेल|रिजेक्ट) (क्यों|हो|हुआ)/i;
const WHY = /\bwhy\b|\breason\b|how come|what happened|what('s| is| went) wrong|क्यों|क्यूं|कारण|वजह|क्या हुआ|\b(kyu|kyun|kyon|wajah|kya hua)\b/i;
// an appointment is something else, and "cancel it" is an instruction rather than a question
const BOOKING = /\b(appointment|booking|consultation|slot)\b|अपॉइ|अपॉय|बुकिंग/i;

type Trouble = "cancelled" | "qc_failed";

const HAPPENED = /what happened|what went wrong|क्या हुआ|\bkya hua\b/i;
const WITHDRAWN = /\bwithdr[ae]w\w*|\bretract\w*|(रिपोर्ट|report).{0,20}(वापस|हटा)/i;
// "which of my tests need me to do something?" Not "what should I do about my risk", which is for a doctor
const NEEDS_ME = /\bneeds? (my )?attention\b|\b(tests?|reports?)\b.{0,25}\bneeds? (me|anything|something|action)\b|\bdo i (need|have) to do (anything|something)\b(?!.*\b(about|for)\b)|\b(anything|something) (i )?(need|have) to do\W*$|मुझे कुछ करना (है|होगा|पड़ेगा)/i;

/** Said outright that something was cancelled or failed, or asked what happened, as a question or not. */
export const saysSomethingWentWrong = (text: string) => !BOOKING.test(text) && [CANCELLED, FAILED, HAPPENED, WITHDRAWN, NEEDS_ME].some((r) => r.test(text));

/** Worth looking at the records for: something went wrong, or the patient wants to know why. */
export const mayBeAboutTrouble = (text: string) => saysSomethingWentWrong(text) || (!BOOKING.test(text) && WHY.test(text));

// who to ask, by name only. The number is given when the patient asks for it (soma-contact.ts)
function contact(account: Account | null, lang: Lang, knowsWhy = false): string {
  const name = account?.organisation_name;
  if (knowsWhy) return lang === "hi" ? `सवाल हों तो कृपया ${name || "अपने अस्पताल"} से संपर्क कीजिए।` : `If you have questions, please contact ${name || "your hospital"}.`;
  return lang === "hi" ? `असली वजह जानने के लिए कृपया ${name || "अपने अस्पताल"} से संपर्क कीजिए।` : `Please contact ${name || "your hospital"} to find out.`;
}

const notSure = (lang: Lang) => (lang === "hi" ? "मुझे इसकी वजह पक्की नहीं पता। पोर्टल में कारण नहीं लिखा है।" : "I'm not sure why. The portal doesn't show the reason.");

/** The answer, one sentence each, or null if nothing here went wrong that the question is about. */
export function troubleAnswer(text: string, tests: Test[], pathname: string, account: Account | null, lang: Lang, reports: Report[] = []): string[] | null {
  if (!mayBeAboutTrouble(text)) return null;
  const hi = lang === "hi";
  const gone = newestFirst(reports.filter((r) => !isStanding(r)));
  if (WITHDRAWN.test(text)) {
    if (!gone.length) return [hi ? "आपकी कोई भी रिपोर्ट वापस नहीं ली गई है।" : "None of your reports has been withdrawn."];
    const r = gone[0]!;
    const on = isWithdrawn(r) && r.withdrawn_at ? formatDate(r.withdrawn_at) : null;
    return [
      hi ? `आपकी रिपोर्ट (ref ${shortRef(r.report_id)})${on ? ` ${on} को` : ""} वापस ले ली गई थी। उस पर भरोसा मत कीजिए।`
        : `Your report ref ${shortRef(r.report_id)} was withdrawn${on ? ` on ${on}` : ""}. It is no longer valid, so please don't rely on it.`,
      notSure(lang), contact(account, lang),
    ];
  }
  if (NEEDS_ME.test(text)) {
    const failed = tests.filter((t) => testStatus(t).key === "qc_failed");
    if (!failed.length && !gone.length) return [hi ? "अभी आपको कुछ करने की ज़रूरत नहीं है।" : "Nothing needs you right now."];
    return [
      ...failed.slice(0, 3).map((t) => (hi ? `आपके ${testName(t)} का सैंपल क्वालिटी जाँच में पास नहीं हुआ।` : `The sample for your ${testName(t)} did not pass the quality check.`)),
      ...(gone.length ? [hi ? "आपकी एक रिपोर्ट वापस ले ली गई है, उस पर भरोसा मत कीजिए।" : "One of your reports was withdrawn, so please don't rely on it."] : []),
      hi ? `इसके लिए कृपया ${account?.organisation_name || "अपने अस्पताल"} से संपर्क कीजिए।` : `Please contact ${account?.organisation_name || "your hospital"} about this.`,
    ];
  }
  const asked: Trouble | null = CANCELLED.test(text) ? "cancelled" : FAILED.test(text) ? "qc_failed" : null;
  const named = whichTest(text, tests, pathname);
  const keyOf = (t: Test) => testStatus(t).key;
  const troubled = (t: Test) => keyOf(t) === "cancelled" || keyOf(t) === "qc_failed";
  // a bare "why" is only ours when it is about a test that did go wrong
  if (!asked && !(named && troubled(named))) return null;

  const about = named ? [named].filter(troubled) : sortTests(tests, "newest").filter((t) => keyOf(t) === asked);
  if (!about.length) {
    if (named) return [hi ? `आपका ${testName(named)} रद्द या फेल नहीं हुआ है। उसकी स्थिति है: ${testStatus(named).label}।` : `Your ${testName(named)} was not cancelled and has not failed. Its status is: ${testStatus(named).label}.`];
    if (asked === "cancelled") return [hi ? "आपका कोई भी टेस्ट रद्द नहीं हुआ है।" : "None of your tests has been cancelled."];
    return [hi ? "आपका कोई भी सैंपल क्वालिटी जाँच में फेल नहीं हुआ है।" : "None of your samples has failed the quality check."];
  }

  return aboutTrouble(about, account, lang);
}

/**
 * What happened to cancelled or failed tests. The reason is given only where the hospital recorded one; where it did not,
 * SOMA says it is not sure and who to ask. A reason is never made up.
 */
export function aboutTrouble(about: Test[], account: Account | null, lang: Lang): string[] {
  const hi = lang === "hi";
  const shown = about.slice(0, 3);
  const said: string[] = [];
  let unknown = false;
  for (const t of shown) {
    if (testStatus(t).key === "cancelled") {
      const on = t.cancelled_at ? formatDate(t.cancelled_at) : null;
      said.push(hi ? `आपका ${testName(t)}${on ? ` ${on} को` : ""} रद्द हुआ था।` : `Your ${testName(t)} was cancelled${on ? ` on ${on}` : ""}.`);
      if (t.cancellation_reason) said.push(hi ? `अस्पताल ने यह कारण लिखा है: ${t.cancellation_reason}` : `Your hospital recorded this reason: ${t.cancellation_reason}`);
      else unknown = true;
    } else {
      said.push(hi ? `आपके ${testName(t)} का सैंपल लैब की क्वालिटी जाँच में पास नहीं हुआ।` : `The sample for your ${testName(t)} did not pass the laboratory's quality check.`);
      unknown = true;
    }
  }
  return [...said, ...(unknown ? [notSure(lang)] : []), contact(account, lang, !unknown)];
}
