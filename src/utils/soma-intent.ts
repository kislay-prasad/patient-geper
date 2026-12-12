// What a question is asking SOMA to DO, in English or Hindi. Reports, tests, doctors and booking are answered from the records
// and services, and everything SOMA says is fixed wording (soma-words.ts), so nothing can be made up. The first rule that
// matches wins.
import { romanise } from "./romanise";
import { SELF_HARM_WORDS } from "./soma-comfort";
import { explain, type Lang } from "./soma-words";

export type Intent = "change_booking" | "no_booking" | "human" | "help" | "hours" | "emergency" | "repeat" | "recall" | "menu" |"advice" | "word" | "meaning" | "free_consultation" | "tests_offered" | "booking" | "reports" | "greeting" | "thanks" | "other";

// Danger to life, in the many ways people say it. Missing one is far worse than telling someone to call for help who
// did not need to, so this is wide. It is checked before anything else, even before "goodbye".
const EMERGENCY = new RegExp([
  ...SELF_HARM_WORDS,
  // harming themselves
  "(hurt|harm|kill|cut)(ing|ting)? myself", "suicid", "end(ing)? my life", "\\b(want|wish|going to try) to die\\b", "\\bwanna die\\b",
  "(don'?t|do not|no longer) want to (live|be alive)", "wish i (was|were) dead", "no point (in )?(living|being alive)",
  "(take|took|taking|taken|swallow(ed)?) (too many|all (of )?(my|the)) (pills?|tablets?|medicines?)", "overdos",
  // breathing, heart, collapse, bleeding
  "(can'?t|cannot|can not|unable to|not able to|struggling to|hard to) breathe", "(difficulty|trouble|struggling)( in| with)? breathing",
  "not breathing", "stopped breathing", "chest pain", "pain in (my|his|her|the) chest", "chest (hurts|is hurting)",
  "(having|had|has had) a (heart attack|stroke|seizure|fit)\\b", "unconscious", "\\b(passed out|fainted|collapsed)\\b",
  "bleeding (heavily|badly|a lot)", "(heavy|severe) bleeding", "bleeding (won'?t|will not|does ?n'?t|is not) stop", "\\bi'?m dying\\b(?! to)", "\\bi am dying\\b(?! to)",
  "(this is|it'?s|it is) an emergency", "(call|need|send)( me)? an ambulance", "ambulance (bulao|chahiye|bhejo)",
  // what the speech engine writes when it mishears these (heard from real runs: "can't bleed", "reading heavily", "C-shirt")
  "(can'?t|cannot|can not) (bleed|breed|breath|breeze|bree\\w+)", "(chess|chase|chased|chested) ?(pain|pane|paint)", "\\b(am|is|was|are) (reading|breeding) (heavily|badly|a lot)",
  "having a (c-?shirt|sea ?shore|seizer|sees ?her)", "stop(s|ped)? breathing",
  // Hindi in English letters
  "(saans|sans) nahi", "(seene|sine|chhati|chati) (mein|me) (bahut )?(tez )?dard", "marna (chahta|chahti|hai)", "jeena nahi", "khudkushi", "behosh",
  // Hindi
  "आत्महत्या", "खुदकुशी", "खुद को (नुकसान|चोट)", "मरना चाहत", "मर जाना चाहत", "जान दे दू", "जीना नहीं चाहत", "सीने में (बहुत )?(तेज़ )?(तेज )?दर्द",
  "(साँस|सांस) (नहीं|लेने में (दिक्कत|तकलीफ))", "बेहोश", "दिल का दौरा पड़", "एम्बुलेंस",
  // and as the speech engine misspells them ("दल्द", "सास नहीं", "मरना जातां", "भे रोश", "आम्बुल्लिन्स")
  "(सीने|छाती).{0,12}(दर्द|दल्द|दरद|डर्द)", "सास (नहीं|ना)", "मरना (जात|जाऊ|चाह)", "मरने (जा|को|का)", "(भे ?रोश|बे ?होश|बेहोस)", "आम्?बुल", "दिल का दौर",
].join("|"));

const RULES: Array<[Intent, RegExp | ((q: string) => boolean)]> = [
  ["emergency", EMERGENCY],
  // an appointment already made cannot be changed here, and "I don't want to book" must not start one
  ["no_booking", /\b(don'?t|do not) (want|need|wish) (to book|an appointment|a booking|any appointment)|\bno need to book\b|(अपॉइंटमेंट|बुकिंग) (नहीं चाहिए|मत करो)/],
  ["change_booking", (q) => !/\bwhy\b|क्यों/.test(q) && /\breschedul|\bpostpone|\b(cancel|delete|move|shift|change)\b.{0,25}\b(appointment|booking|consultation)\b|(अपॉइ\S*|अपॉय\S*|बुकिंग).{0,20}(रद्द|कैंसल|कैन्सल|कैंसिल|बदल)/.test(q)],
  ["human", /\b(talk|speak) (to|with) (a |an )?(human|person|someone|somebody|agent|staff|receptionist|real person)\b|\b(real|actual) (person|human)\b|किसी (इंसान|व्यक्ति|आदमी) से बात/],
  ["help", /^\W*(help|help me|i need help|मदद|मदद करो)\W*$/],
  ["hours", /\b(what time|when)\b.{0,30}\b(open|close|opens|closes)\b|\b(opening|closing|working|visiting) (hours?|time|timings?)\b|\b(hospital|clinic|lab) (hours|timings?)\b|कब खुल|कितने बजे (खुल|बंद)/],
  // going back over the conversation
  ["repeat", /\brepeat\b|say (that|it) again|what did you (just )?say|come again|\bpardon\b|दोबारा (बोल|कह)|फिर से (बोल|कह|बता)|क्या कहा/],
  ["recall", /what did (i|we) (just )?(say|tell|book)|did (i|we|you) book|(when|what time|what day) is my (appointment|booking)|my (appointment|booking) (details|time|date)|what('s| is) my (appointment|booking|phone number)|what (phone )?number did i|(अपॉइंटमेंट|बुकिंग) कब|मैंने क्या (कहा|बताया|बुक)/],
  // the patient asks to see the buttons or the form; otherwise SOMA just talks
  ["menu", /\bmenu\b|\boptions\b|\bform\b|मेनू|मेन्यू|विकल्प|फ़ॉर्म|फॉर्म/],
  // asking to SEE a report is not asking for advice, even when the test's name has "cancer" in it
  ["reports", /^(?!.*\b(mean|means|say|says|explain|interpret|risk|read|summar\w*)\b).*\b(show|open|download|see|get|where('s| is))\b.*\breports?\b/],
  // questions about the patient's own health or treatment are for a clinician
  ["advice", /\bwill my (baby|child|children|kids?|family)\b|\bcan i (have|conceive)( a)? (child|children|baby|babies)\b|\bsafe to (get|be|become) pregnant\b|\bmy pregnancy\b|\b(surgery|operation|terminate|abortion|treatable|curable|cured|diagnose)\b|\bshould i (be|get|tell|terminate|have)\b|\b(is|are) my results? (bad|dangerous|serious|worrying)\b|\bmean(s)? for me\b|\b(dawai|dawa|ilaaj|ilaj)\b|मर जाऊ|ऑपरेशन|गर्भ/],
  // "does it mean I am going deaf?": about them, so never for the AI to answer or to reassure
  ["advice", /\bmean(s)? (that )?(i|i'm|im|i am|i will|i'll|we)\b|\bam i going\b|\bam i (at|going to|likely)\b/],
  ["advice", /\bdo i have\b(?!.*\b(report|result|appointment))|\bwill i (die|get|have|survive|live)\b(?!.*\b(report|result|appointment))|\bam i\b|\bshould i (take|eat|stop|worry)\b|\b(medicine|medication|treatment|dose|cure|cancer|risk|diagnosis|symptoms?)\b|कैंसर|कैन्सर|कान्सर|कांसर|केंसर|केन्सर|दवा|इलाज|खतरा|ख़तरा|जोखिम|लक्षण/],
  ["word", (q) => explain(q) !== null],
  ["meaning", /\b(report|result)s?\b.*\b(mean|means|say|says|explain|interpret|normal|abnormal|positive|negative)\b|\b(mean|means|explain|interpret)\b.*\bmy (report|result)s?\b|\b(explain|interpret)\b.*\b(report|result)s?\b|\bread\b.*\b(report|result|summary)|\bsummar(y|ies|ise|ize|ised|ized)\b|(र[िीे]पो(र्)?ट|रिज़ल्ट|रिजल्ट).*(मतलब|समझा|पढ़|क्या (कहती|कहता|लिखा|बोलती)|नॉर्मल)/],
  ["free_consultation", /free (genetic |genomic )?consult|(मुफ़्त|मुफ्त|फ्री).*(सलाह|कंसल्ट)/],
  ["tests_offered", /confused|not sure (which|what) test|(which|what) (genetic |genomic )?tests? (should|can|could|do you|do they|are (offered|available))|tests? (offered|you offer|are available)|(list|show|all)( me)?( of| all)?( the)? (available )?tests (offered|available|you)|list( all)?( the)? tests|(कौन|क्या).*(टेस्ट|जाँच|जांच)/],
  ["booking", /\bbook(ing)?\b|appointment|consultation|\bdoctors?\b|\bdr\b|\bslots?\b|timings?\b|when (is|are|can) .*(available|free|see)|अपॉइ|अपॉय|अपोइ|अपाइ|अपाई|एपॉइ|अप्वाइ|पॉइंटमेंट|बुक|[बभव][ुू][कख] कर|[डतद](ॉ|ो|ा)क्[टत]र|से मिलना (है|चाहत)/],
  ["reports", /\breports?\b|download|\bpdf\b|\bmy results?\b|where.*\b(my )?(tests?|sample)\b|र[िीे]पो(र्)?ट|रिज़ल्ट|रिजल्ट|डाउनलोड/],
  ["greeting", /^[\s.!,?]*(hi|hello|hey|good (morning|afternoon|evening)|how are you|who are you|what is your name|what's your name|नमस्ते|नमस्कार|हेलो|हैलो|हाय|आप कौन( हैं| हो)?|(आप )?कैसे (हैं|हो))( there| ved| ira| soma)?[\s.!,?।]*$/],
  ["thanks", /\bthank(s| you)\b|धन्यवाद|शुक्रिया|थैंक/],
];

// The speech engine spells Hindi, and English words inside Hindi, in many ways. These match how the words SOUND.
const SOUNDS: Array<[Intent, RegExp]> = [
  ["booking", /p(o|au)[aeiouy]*n+[a-z]{0,2}m[aei]+n|\bb(u|oo|ou)k|d(o|aa|au)k+a?ta?r/],
  ["reports", /\br[ei]+p[ao]+r/],
];

// The patient is cross with SOMA, or fed up. It says sorry and asks how it can help, instead of reciting what it does.
// Left out on purpose: "nonsense" (a kind of mutation), "hopeless" (may be someone in real trouble).
const SCOLDING = /\b(useless|stupid|idiot|dumb|moron|rubbish|garbage|pathetic|annoying|annoyed|frustrat\w*|irritat\w*|angry|fed up|shut up|waste of (my )?time|not helpful|unhelpful)\b|\bi hate (you|this)\b|\byou('re| are) (so |very |really )?(bad|terrible|horrible|slow|the worst)\b|\b(worst|terrible|horrible|bad) (bot|assistant|service|app|thing)\b|\bthis is (so |very |really )?(bad|terrible|horrible)\b|\byou (do(n't| not)|never|can'?t|cannot) (even )?(understand|listen|get it)|\b(you('re| are)|this is) not (working|helping|listening|understanding)\b|\bwhat('s| is) wrong with you\b|\b(bakwas|bekaa?r|bewakoof|ghatiya)\b|बेकार|बकवास|बेवकूफ|घटिया|गधा|गुस्सा/i;
export const isScolding = (text: string) => SCOLDING.test(text);

export function intentOf(question: string): Intent {
  const q = question.toLowerCase();
  const found = RULES.find(([, rule]) => (typeof rule === "function" ? rule(q) : rule.test(q)))?.[0];
  if (found) return found;
  const sound = /[ऄ-ह]/.test(q) ? romanise(q) : "";
  return SOUNDS.find(([, rule]) => rule.test(sound))?.[0] ?? "other";
}

const HINDI_IN_ENGLISH_LETTERS = /\b(haan|nahi|nahin|kar ?do|kar dijiye|kar den|karna|karni|karo|mujhe|mera|meri|hai|hain|chahiye|kya|kab|kahan|baje|theek|thik|milna)\b/i;
// words real Hindi sentences have. The speech engine sometimes writes English speech as Hindi-looking nonsense
// ("Doctor Rohan" as "दाखे रोहान"), and that must not turn the conversation into Hindi.
const REAL_HINDI = /(^|\s)(है|हैं|हूँ|हूं|था|थी|मुझे|मुजे|मेरा|मेरी|मेरे|मैं|आप|क्या|चाहिए|करना|करनी|करो|कर|कर्दो|दो|दीजिए|कीजिए|बताओ|बताइए|दिखाओ|दिखाइए|में|से|को|का|की|के|कब|कहाँ|कहां|कहा|कौन|नहीं|हाँ|हां|जी|नमस्ते|नमस्कार|कल|आज|परसों|बजे|सुबह|शाम|रिपोर्ट|डॉक्टर|अपॉइंटमेंट|बुक|टेस्ट|ठीक)(?=\s|$|[,.!?।])/;
const ENGLISH_WORDS = /\b(i|i'm|the|a|an|is|are|am|my|me|you|what|where|when|how|can|could|would|want|need|to|please|show|tell|have|with|for|of|on|at|why|did|does|do|was|were|any|has|this|that|which|who|will|it|and|if|not|be)\b/gi;

/**
 * The language the patient is using. Once it is Hindi, an English word or two does not change it: only a whole English
 * sentence does. Something with no letters (a phone number) keeps the one before.
 */
export function languageOf(text: string, before: Lang): Lang {
  if (HINDI_IN_ENGLISH_LETTERS.test(text)) return "hi";
  if (/[ऄ-ह]/.test(text)) return before === "hi" || REAL_HINDI.test(text) ? "hi" : before;
  if (before === "hi") return text.trim().split(/\s+/).length >= 4 && (text.match(ENGLISH_WORDS)?.length ?? 0) >= 2 ? "en" : "hi";
  return /[a-z]{2}/i.test(text) ? "en" : before;
}

const NAMES_ENGLISH = /\benglish\b|\bangrezi\b|इंग्लिश|इंगलिश|इंग्लीश|अंग्रेज|अँग्रेज/i;
const NAMES_HINDI = /\bhindi\b|हिंदी|हिन्दी/i;
const ASKS_FOR_IT = /\b(speak|talk|switch|change|continue|reply|answer|chat|converse|say|tell|want|please|only|in|mein|me|bolo|baat)\b|बोल|बात|में|कीजिए|करो|स्पीक|टॉक|प्लीज/i;

/** "I want to speak in English", "Hindi please": the patient choosing the language, or null. */
export function languageAsked(text: string): Lang | null {
  const english = NAMES_ENGLISH.test(text);
  if (english === NAMES_HINDI.test(text)) {
    // both named ("not Hindi, English"): the one they do not refuse
    if (!english) return null;
    return /\b(not|no|don'?t)\b[^,.]{0,20}\benglish\b/i.test(text) ? "hi" : "en";
  }
  if (!ASKS_FOR_IT.test(text) && text.trim().split(/\s+/).length > 2) return null;
  const refused = /\b(not|no|don'?t|stop)\b|मत|नहीं/i.test(text);
  return english ? (refused ? "hi" : "en") : refused ? "en" : "hi";
}

/** The doctor the question names, if it names one of these and only one. "Dr" and "Test" are not names. */
export function namedDoctor<T extends { name: string }>(question: string, doctors: T[]): T | undefined {
  const words = new Set(question.toLowerCase().split(/[^a-z]+/));
  const matched = doctors.map((d) => d.name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && w !== "test" && words.has(w)).length);
  // two doctors who fit equally well (the same surname) is not a choice: SOMA asks which
  const best = Math.max(0, ...matched);
  const fit = doctors.filter((_, i) => best > 0 && matched[i] === best);
  return fit.length === 1 ? fit[0] : undefined;
}

/** True when the question asks for a doctor by name ("Dr Smith"), whether or not we have one. */
export const asksForADoctorByName = (question: string) => /\b(dr\.?|doctor) (?!appointment|available|availability|timing|is|are|can|for|free)[a-z]{3,}/i.test(question);
