// Is the patient asking SOMA to explain something ("What is a hearing loss panel?", "Why this test?"), which a local model
// may answer from the page? Not for their own result: that is only ever the summary a clinician approved. Not for advice.

const ASKS = /\b(what('s| is| are| does)|whats|why|tell me about|explain|how does|how is)\b|क्या (है|हैं|होता|होती)|क्यों|क्यूं|के बारे में|समझा|\bkya (hai|hota|hoti)\b|\b(kyu|kyun|kyon)\b/i;
const OWN_RESULT = /\b(report|result|summary)s?\b|\b(find|found|show(ed)?)\b|र[िीे]पो(र्)?ट|रिज़ल्ट|रिजल्ट|नतीज/i;
const ABOUT_SOMA = /\b(what|how) (can|are|do) you\b|\byour name\b|\bwho are you\b/i;
const ADVICE = /\bmean(s)? (that )?(i|i'm|im|i am|i will|i'll|we)\b|\brisk\b|\bdo i\b(?!.*\b(take|need|have) (this|the|a) test)|\bam i\b|\bshould i\b|\bwill (i|my)\b|\b(medicine|medication|treatment|dose|cure|diet|symptoms?)\b|खतरा|ख़तरा|जोखिम|दवा|इलाज|लक्षण/i;
const A_TEST = /\b(panel|screening|test|testing|sequencing)\b|पैनल|टेस्ट|जाँच|जांच|स्क्रीनिंग/i;

// Questions about something shown in the portal: "Why is the first report cancelled?", "When was this one ordered?"
const WH = /\b(why|what|whats|when|which|how come)\b|क्यों|क्यूं|क्या|कब|कौन|\b(kyu|kyun|kyon|kya|kab|kaun)\b/i;
const STATUS = /\bcancel(l?ed|lation)?\b|quality check|did(n't| not) pass|\bfailed\b|rejected|in progress|not started|\bpending\b|\bdelay(ed)?\b|\bstatus\b|\bwithdr[ae]wn?\b|\bretracted\b|\breplaced\b|\bamended\b|\bcorrected\b|\bremoved\b|\bmissing\b|not (available|ready|there|showing)|रद्द|कैंसल|कैन्सल|कैंसिल|वापस|हटा|\bradd\b/i;
const ON_PAGE = /\bsteps?\b|\bsample\b|\bordered\b|\breference\b|\b(this|the) (page|screen)\b|\b(first|second|third|last|top|this) (one|report|test)\b|पेज|पहल[ीा] |सैंपल/i;
const MEANING = /\b(say|says|mean|means|results?|found|find|summary|normal|positive|negative)\b|मतलब|नतीज/i;
const WHY = /\bwhy\b|how come|क्यों|क्यूं|\b(kyu|kyun|kyon)\b/i;
const YES_NO = /^\s*(is|are|was|were|has|have|did)\b/i;
const ABOUT_MY_HEALTH = /\bdo i (have|get|need)\b(?!.*\b(test|report))|\bam i\b|\bshould i\b|\bwill i\b/i;
const HEALTH = /\brisk\b|\b(medicine|medication|treatment|dose|cure|diet|symptoms?)\b|खतरा|ख़तरा|जोखिम|दवा|इलाज|लक्षण/i;
export const isQuestion = (text: string) => WH.test(text) || /\?\s*$|^\s*(how|is|are|was|did|does|tell|explain)\b|कैसे|कहाँ|कहां/i.test(text);

// "How many tests have I taken?"
const COUNT = /\bhow many\b|कितने|कितनी|\b(kitne|kitni)\b/i;
const COUNTED = /\b(tests?|reports?)\b|टेस्ट|रिपोर्ट/i;
/** Counting is done by the portal itself: a model can add up wrongly. */
// "where has my test reached?" is about how far the tests are, not a request for a report. A test named in the
// question ("my cardiac test") is answered about by itself instead
const PROGRESS = /\bwhere (is|are|has|have)\b.{0,20}\bmy tests?\b|\b(status|progress) of my tests?\b|\bmy tests? (status|progress)\b|^\W*(show|see|check)( me)? my tests\W*$|टेस्ट (कहाँ|कहां) तक|टेस्ट का (स्टेटस|क्या हुआ)/i;
export const asksTestCount = (text: string) => (COUNT.test(text) || PROGRESS.test(text)) && /\btests?\b|टेस्ट/i.test(text) && !/reports?\b|रिपोर्ट/i.test(text) && !BOOKING.test(text);

export const STATUS_HINDI: Record<string, string> = { "Report released": "रिपोर्ट तैयार", "In progress": "प्रक्रिया में", "Needs attention": "ध्यान देने की ज़रूरत", "Cancelled": "रद्द", "Being prepared": "तैयारी में" };

export function countOfTests(statuses: string[], lang: "en" | "hi"): [string, string] {
  const each = new Map<string, number>();
  for (const s of statuses) each.set(s, (each.get(s) ?? 0) + 1);
  const parts = Array.from(each, ([status, n]) => `${n} ${lang === "hi" ? (STATUS_HINDI[status] ?? status.toLowerCase()) : status.toLowerCase()}`).join(", ");
  const total = statuses.length;
  const first = lang === "hi" ? `आपके कुल ${total} टेस्ट हैं।` : `You have ${total} ${total === 1 ? "test" : "tests"} in total.`;
  return [first, parts ? `${parts}.` : ""];
}

// words that belong to making an appointment
const BOOKING = /\b(doctors?|dr|slots?|time|timing|date|day|appointment|book(ing)?|available|phone|number|consult\w*)\b|डॉक्टर|समय|तारीख|अपॉइंट|नंबर|बुक/i;

/** A question that has nothing to do with the appointment being made, so it is not taken as an answer to it. */
export const isAboutSomethingElse = (text: string) => isQuestion(text) && !BOOKING.test(text);

function asksAboutPage(text: string): boolean {
  if (HEALTH.test(text) || /\bmean(s)? (that )?(i|i'm|im|i am|i will|i'll|we)\b/i.test(text)) return false;
  if (COUNT.test(text) && COUNTED.test(text) && !BOOKING.test(text)) return true;
  // what happened to something ("withdrawn", "cancelled"), asked as a question
  if (STATUS.test(text) && (WH.test(text) || YES_NO.test(text))) return true;
  // every other "why" about the portal. What a result says or means stays with the doctor's summary
  if (MEANING.test(text) || ABOUT_MY_HEALTH.test(text) || ABOUT_SOMA.test(text)) return false;
  return WHY.test(text) || (WH.test(text) && ON_PAGE.test(text));
}

const MEDICAL = /\b(panels?|screening|sequencing|genes?|genetic|genome|dna|variants?|mutations?|carrier|cancer|disease|disorder|condition|inherit\w*)\b|\b(what|explain|about)\b.*\btest\b|पैनल|जीन|बीमारी|आनुवंशिक|स्क्रीनिंग/i;

/** "Please check with your doctor" belongs under a medical explanation, not under a date, a count or a status. */
export const needsWarning = (text: string) => MEDICAL.test(text) && !STATUS.test(text) && !COUNT.test(text) && !/\b(ordered|when|how many)\b|कब/i.test(text);

// "How do genes pass from parents to children?": general science, as long as nothing in it is about the patient
const HOW_GENES_WORK = /^\s*how (do|does|are|is|can) (a |the )?(genes?|dna|mutations?|variants?|chromosomes?)\b(?!.*\b(i|my|me|we|our|us)\b)/i;

/** `medical`: the rules took it for a health question, so it must clearly be about a test to be explained. */
export function asksToExplain(text: string, medical = false): boolean {
  if (asksAboutPage(text) || HOW_GENES_WORK.test(text) || asksTestCount(text)) return true;
  if (!ASKS.test(text) || OWN_RESULT.test(text) || ABOUT_SOMA.test(text) || ADVICE.test(text)) return false;
  return !medical || A_TEST.test(text);
}

// "what can you see on this page?", "read this screen", "is page par kya hai"
const THIS_SCREEN = /\b(what|can you|do you)\b.{0,30}\b(this|the|my) (page|screen)\b|\b(read|explain|summari[sz]e|describe|tell me about)\b.{0,15}\b(this|the) (page|screen)\b|\b(what am i looking at|what('s| is) (on )?(here|this))\b|(इस|ये|यह) (पेज|स्क्रीन)|\b(is|ye|yeh) (page|screen)\b/i;
export const asksAboutThisScreen = (text: string) => THIS_SCREEN.test(text);

/** What is written on the page the patient is looking at, without SOMA's own bar and answers. */
export function pageText(): string {
  const parts = Array.from(document.getElementById("main")?.children ?? []).filter((c) => !c.classList.contains("soma-search"));
  return parts.map((c) => (c as HTMLElement).innerText ?? c.textContent ?? "").join("\n").trim().slice(0, 5000);
}
