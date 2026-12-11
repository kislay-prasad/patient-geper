// Reads a date, a time, a phone number or a yes/no out of what the patient said, in English or Hindi.

const NUMBERS: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, thirty: 30,
  शून्य: 0, ज़ीरो: 0, जीरो: 0, एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, छे: 6, सात: 7, आठ: 8, नौ: 9, दस: 10, ग्यारह: 11, बारह: 12,
};

// Hindi written in English letters, and English words the speech engine writes in Hindi letters: "kal", "टुमॉरो".
const SAME_AS: Array<[string, string]> = [
  ["कल", "kal टुमॉरो टुमारो टुमोरो टुमोर्रो"], ["परसों", "parso parson"], ["आज", "aaj टुडे"], ["बजे", "baje bje"],
  ["सुबह", "subah subha सुबा सुभा सुबे मॉर्निंग"], ["शाम", "shaam sham ईवनिंग"], ["दोपहर", "dopahar dopehar आफ्टरनून"], ["रात", "raat"],
  ["तारीख", "tarikh tareekh"], ["साढ़े", "saadhe sadhe साडे साड़े"], ["pm", "पीएम"], ["am", "एएम"],
  ["सोमवार", "somvar somwar मंडे मन्डे"], ["मंगलवार", "mangalvar mangalwar ट्यूसडे ट्यूज़डे ट्यूजडे"], ["बुधवार", "budhvar budhwar वेडनेसडे वेंसडे वेनसडे"],
  ["गुरुवार", "guruvar guruwar थर्सडे"], ["शुक्रवार", "shukravar shukrawar फ्राइडे फ़्राइडे"], ["शनिवार", "shanivar shaniwar सैटरडे सेटरडे"], ["रविवार", "ravivar raviwar संडे सन्डे"],
  ["1", "ek वन"], ["2", "टू"], ["3", "teen थ्री तिन"], ["4", "char chaar फोर फ़ोर"], ["5", "paanch panch फाइव फ़ाइव पाच"], ["6", "chhe chah सिक्स"],
  ["7", "saat सेवन"], ["8", "aath एट आट"], ["9", "nau नाइन नो"], ["0", "शुन्य शुन्या"], ["10", "das टेन तास"], ["11", "gyarah इलेवन"], ["12", "barah ट्वेल्व"], ["30", "थर्टी"],
];
const ALIASES = new Map(SAME_AS.flatMap(([to, from]) => from.split(" ").map((w) => [w, to] as const)));

const UNITS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const UNIT_TH = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"];
const TEEN_TH = ["tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
const BIGGER: Record<string, number> = { thirteen: 13, fourteen: 14, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, forty: 40, fifty: 50 };
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50 };
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** English numbers the list above does not have: "twenty one" is 21, "twenty third" is 23rd, "fifteenth" is 15th. */
function bigNumbers(text: string): string {
  return text
    .replace(new RegExp(`\\b(twenty|thirty)[\\s-](${UNIT_TH.join("|")})\\b`, "g"), (_, ten, unit) => ordinal(TENS[ten]! + UNIT_TH.indexOf(unit) + 1))
    .replace(new RegExp(`\\b(twenty|thirty|forty|fifty)[\\s-](${UNITS.join("|")})\\b`, "g"), (_, ten, unit) => String(TENS[ten]! + UNITS.indexOf(unit) + 1))
    .replace(new RegExp(`\\b(${TEEN_TH.join("|")}|thirtieth)\\b`, "g"), (word) => ordinal(word === "thirtieth" ? 30 : TEEN_TH.indexOf(word) + 10))
    .replace(new RegExp(`\\b(${Object.keys(BIGGER).join("|")})\\b`, "g"), (word) => String(BIGGER[word]));
}

/** Lower case, Hindi digits as 0-9, number words as digits, and one spelling for each date and time word. */
function plain(text: string): string {
  return bigNumbers(text.toLowerCase())
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    // "कर दो" means "do it": that दो is not the number two
    .replace(/(कर|दे|रख|बता|लिख|डाल|लगा|करवा|बुक) ?दो(?=\s|$|[,.!?।])/g, "$1")
    .split(/(\s+|[,.!?।](?=\s|$))/)
    .map((w) => ALIASES.get(w) ?? (Object.prototype.hasOwnProperty.call(NUMBERS, w) ? String(NUMBERS[w]) : w))
    .join("");
}

const MONTHS = [
  /jan(?:uary)?|जनवरी/, /feb(?:ruary)?|फ़रवरी|फरवरी/, /mar(?:ch)?|मार्च/, /apr(?:il)?|अप्रैल/, /may|मई/, /june?|जून/,
  /july?|जुलाई/, /aug(?:ust)?|अगस्त/, /sep(?:t|tember)?|सितंबर|सितम्बर/, /oct(?:ober)?|अक्टूबर|अक्तूबर/, /nov(?:ember)?|नवंबर|नवम्बर/, /dec(?:ember)?|दिसंबर|दिसम्बर/,
];
const MONTH = MONTHS.map((m) => m.source).join("|");
const monthNumber = (word: string) => MONTHS.findIndex((m) => new RegExp(`^(?:${m.source})$`).test(word));
// Monday first
const DAYS = [/monday|सोमवार|म[नं][डद]े/, /tuesday|मंगलवार/, /wednesday|बुधवार/, /thursday|गुरुवार|बृहस्पतिवार|वीरवार/, /friday|शुक्रवार/, /saturday|शनिवार/, /sunday|रविवार|इतवार/];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plus = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

// "not Monday", "except the 15th", "I don't want the first one": the thing named is the one they do not want
const REFUSED = /\b(?:not|except|other than|last|previous|(?:don'?t|do not) (?:want|like))\s+(?:(?:on|at|the|this)\s+)*(?:tomorrow|today|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th)(?:\s+(?:one|doctor|time|option))?|\d{1,2}(?:[:.]\d\d)?(?:st|nd|rd|th)?(?:\s*(?:am|pm|o'?clock))?)\b/gi;
const CHANGED_MIND = /\b(?:no sorry|no no|sorry|actually|i mean|or rather|no)\b[,.]?/i;

/** What they mean in the end: "Monday, no, Tuesday" is Tuesday. */
function latest<T>(text: string, read: (part: string) => T | null): T | null {
  const kept = text.replace(REFUSED, " ");
  const parts = kept.split(CHANGED_MIND);
  for (let i = parts.length - 1; i >= 0; i--) {
    const found = read(parts[i]!);
    if (found !== null) return found;
  }
  return read(kept);
}

/** The date meant, as YYYY-MM-DD. `asked`: SOMA has just asked for the date, so a bare day number counts. */
export function parseDate(text: string, today = new Date(), asked = false): string | null {
  return latest(text, (part) => readDate(part, today, asked));
}

function readDate(text: string, today: Date, asked: boolean): string | null {
  // "first December", "December the third"
  const spelled = text.toLowerCase().replace(new RegExp(`(?<!(?:twenty|thirty)[\\s-])\\b(${UNIT_TH.join("|")})\\b(?=\\s+(?:of\\s+)?(?:${MONTH})(?![a-z]))`, "g"), (w) => ordinal(UNIT_TH.indexOf(w) + 1))
    .replace(new RegExp(`\\b(${MONTH})\\s+(?:the\\s+)?(${UNIT_TH.join("|")})\\b`, "g"), (_, month, w) => `${month} ${ordinal(UNIT_TH.indexOf(w) + 1)}`);
  const t = plain(spelled);
  const later = t.match(/(\d{1,2})\s*(?:दिन|din)\s*(?:के\s*)?(?:बाद|baad)/) ?? t.match(/(?:after|in)\s+(\d{1,2})\s+days?/);
  if (later) return iso(plus(today, +later[1]));
  const weeks = t.match(/(?:after|in)\s+(a|\d)\s+weeks?\b/);
  if (weeks) return iso(plus(today, 7 * (weeks[1] === "a" ? 1 : +weeks[1]!)));
  // "परसों", also as the speech engine misspells it: "पर्सो", "पर सोग"
  if (/day after|डे आफ्टर|कल के बाद|प(?:र ?|र्)स[ोौूु]|बर ?[सश]ो/.test(t)) return iso(plus(today, 2));
  if (/tomorrow|(^|\s)(कल(्?(को|का))?|तल(?= आ))(\s|$|[,.।?!])/.test(t)) return iso(plus(today, 1));
  if (/\btoday\b|(^|\s)आज(\s|$|[,.।?])/.test(t)) return iso(today);

  const dayFirst = t.match(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?(${MONTH})(?![a-z])`));
  const monthFirst = t.match(new RegExp(`(?<![a-z])(${MONTH})\\s*(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)`));
  // day first: 17/12, 17-12, 17.12.2026. A dot needs the year, or "2.30" would be a date
  const slashed = t.match(/(?<![\d/.:-])(\d{1,2})[/-](\d{1,2})(?:[/-](?:20)?\d\d)?(?![\d/-])/) ?? t.match(/(?<![\d.:])(\d{1,2})\.(\d{1,2})\.(?:20)?\d\d(?!\d)/);
  const named = dayFirst ? { day: +dayFirst[1], month: monthNumber(dayFirst[2]) } : monthFirst ? { day: +monthFirst[2], month: monthNumber(monthFirst[1]) }
    : slashed && +slashed[2] >= 1 && +slashed[2] <= 12 ? { day: +slashed[1], month: +slashed[2] - 1 } : null;
  if (named) {
    const month = named.month;
    let date = new Date(today.getFullYear(), month, named.day);
    if (date < plus(today, 0)) date = new Date(today.getFullYear() + 1, month, named.day);
    return date.getMonth() === month ? iso(date) : null; // 31 February is not a date
  }

  const weekday = DAYS.findIndex((d) => d.test(t));
  if (weekday >= 0) {
    const now = (today.getDay() + 6) % 7;
    return iso(plus(today, (weekday - now + 7) % 7 || 7));
  }
  if (/\bnext week\b|अगले (हफ़्ते|हफ्ते|सप्ताह)/.test(t)) return iso(plus(today, 7));

  const alone = t.match(/(\d{1,2})\s*(?:st|nd|rd|th|तारीख)/) ?? (asked ? t.match(/^\s*(?:(?:on|the|date|number|नंबर)\s+)*(\d{1,2})(?:\s+(?:को|please))*[\s.।!?]*$/) : null);
  if (alone) {
    const day = +alone[1];
    for (let m = 0; m < 3; m++) {
      const date = new Date(today.getFullYear(), today.getMonth() + m, day);
      if (date.getDate() === day && date >= plus(today, 0)) return iso(date);
    }
  }
  return null;
}

/** The time meant, as HH:MM. `asked`: SOMA has just asked for the time, so a bare number counts. */
export function parseTime(text: string, asked = false): string | null {
  return latest(text, (part) => readTime(part, asked));
}

function readTime(text: string, asked: boolean): string | null {
  const t = plain(text).replace(/\ba\.\s?m\.?/g, "am").replace(/\bp\.\s?m\.?/g, "pm")
    // "in 10 minutes" and "2 hours" are how long, not what time
    .replace(/\b\d+\s*(minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)\b/g, " ");
  if (/\b(12 )?noon\b/.test(t)) return "12:00";
  const joined = asked ? t.match(/^\D*?\b([01]\d|2[0-3])([0-5]\d)\b\D*$/) : null; // "1430"
  const half = t.match(/(?:half past|साढ़े|साढे)\s*(\d{1,2})/);
  const past = t.match(/(?:quarter past|सवा)\s*(\d{1,2})/);
  const to = t.match(/(?:quarter to|पौने)\s*(\d{1,2})/);
  const clock = t.match(/(\d{1,2})[:.](\d{2})/);
  const marked = t.match(/(\d{1,2})(?:\s+(30|15|45))?\s*(?:am\b|pm\b|o'?\s?clock|बजे)/) ?? t.match(/\bat (\d{1,2})(?:\s+(30|15|45))?(?!\d|st|nd|rd|th)/);
  // a time inside an answer: "four will work for me", "it is fine on four", "four in the afternoon works". Never a date or a count.
  const NOT_TIME = `(?!\\d|\\s*(?:st|nd|rd|th|people|persons?|reports?|tests?|doctors?|times?|days?|weeks?|of|${MONTH})(?![a-z]))`;
  const FITS = "(?:fine|good|ok|okay|works?|suits?|perfect|great|best|better|convenient|do|take|choose|pick|prefer|want|need|like|go with|go for|make it)";
  const fits = t.match(new RegExp(`\\b${FITS}\\s+(?:on|at|for|with|is|the)?\\s*(?:around |about )?(\\d{1,2})${NOT_TIME}`))
    ?? t.match(new RegExp(`(?<![\\d:.])\\b(\\d{1,2})(?:\\s+(30|15|45))?(?:\\s+(?:in the )?(?:morning|afternoon|evening|night))?\\s+(?:will|would|should|shall|can|could|works?|is|are|sounds?|looks?|suits?|be)\\b${""}`));
  // "the second one works", "that one is fine": a choice from a list, not one o'clock
  const pointing = /\b(?:the|that|this|which|any|another|each|every|no|first|second|third|fourth|last|next|other|same|1st|2nd|3rd|4th)\s+(?:\w+\s+)?one\b|\bone (?:of|more)\b/.test(text.toLowerCase());
  const bare = asked ? t.match(/^\D*?(\d{1,2})(?:\s+(30|15|45))?\D*$/) : null;
  const found = joined ? [joined[1], joined[2]] : half ? [half[1], "30"] : past ? [past[1], "15"] : to ? [String(Number(to[1]) - 1 || 12), "45"] : clock ? [clock[1], clock[2]] : marked ? [marked[1], marked[2]] : fits && !pointing ? [fits[1], fits[2]] : bare ? [bare[1], bare[2]] : null;
  if (!found) return null;
  let hour = Number(found[0]);
  const minute = Number(found[1] ?? 0);
  if (/\bpm\b|afternoon|evening|night|दोपहर|शाम|रात/.test(t)) { if (hour < 12) hour += 12; }
  else if (!/\bam\b|morning|सुबह/.test(t) && hour >= 1 && hour <= 7) hour += 12; // clinics are open by day
  if (/\bam\b/.test(t) && hour === 12) hour = 0;
  return hour <= 23 && minute <= 59 ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` : null;
}

export type Period = "morning" | "afternoon" | "evening";
/** A part of the day instead of a time: "in the morning", "शाम को". "Good morning" is only a greeting. */
export function periodOfDay(text: string): Period | null {
  const t = plain(text).replace(/\bgood (morning|afternoon|evening)\b/g, " ");
  return /\bmorning\b|सुबह/.test(t) ? "morning" : /\bafternoon\b|दोपहर/.test(t) ? "afternoon" : /\bevening\b|शाम/.test(t) ? "evening" : null;
}

/** The digits said, in order. "Double eight" is two eights. */
export function digitsIn(text: string): string {
  return plain(text)
    .replace(/(?:double|डबल)\s*(\d)/g, "$1$1")
    .replace(/(?:triple|ट्रिपल)\s*(\d)/g, "$1$1$1")
    .replace(/\D/g, "");
}

const NO = /\s(no|nope|nah|never|don'?t|doesn'?t|isn'?t|won'?t|wouldn'?t|can'?t|couldn'?t|shouldn'?t|not|rather not|instead|else|another|different|other|cancel|कैंसल|कैन्सल|change|चेंज|wrong|nahi|nahin|mat|नहीं|नही|नो|मत|रद्द|गलत|ग़लत|बदल\S*)\s/;
// any simple way of agreeing: "okay book it", "I confirm", "haan kar do", "book kar do", "ओके"
const YES = /\s(sounds good|looks good|all good|proceed|yes|yeah|yep|yup|sure|ok|okay|okey|confirm\S*|correct|right|done|fine|perfect|absolutely|please do|do it|go ahead|book|haan|haa|han|ha|ji|theek|thik|sahi|bilkul|kar ?do|kar dijiye|kar den|kar de|हाँ|हां|हान|हा|जी|ठीक|तीक|टीक|सही|पक्का|बिल्कुल|बिलकुल|कर ?दो|कर दीजिए|कर दीजिये|कर दें|कर दे|कीजिए|करिए|बुक|बूक|यस|येस|ओके|ओक्के|कन्फर्म|कंफर्म|कनफर्म|डन)\s/;

// the everyday ways of saying yes that have none of the obvious words: "use it", "go for it", "let's go with it", "that works"
const YES_MORE = /\s(use (it|that|this|the (old|same)( one| number)?)|go (for|with) (it|that|this)|let'?s (do|go|use|try|book|take|keep)( it| that| this| with it)?|lets (do|go|use|try|book|take|keep)( it| that| this)?|do that|that works|it works|(will|would|should|can|could|gonna|going to) work|works? for me|works? fine|works? well|that'?ll do|that will do|of course|certainly|definitely|alright|all right|cool|great|nice|wonderful|awesome|excellent|good|go on|carry on|that'?s (right|fine|good|great|perfect|correct|it)|that is (right|fine|good|great|perfect|correct)|it'?s (fine|good|great|perfect|okay|ok)|it is (fine|good|great|perfect|okay|ok)|exactly|totally|for sure|by all means|i agree|agreed|i'?m in|i guess so|take it|keep it|make it so|you bet|fine by me|good with me|ok with me|okay with me|works|yes please|yess+|yeahh+|chalega|chalegi|chalo|chaliye|chalte hain|kar lo|kar lijiye|le lo|use kar ?lo|use karo|yahi|yehi|wahi chalega|haan ji|ठीक रहेगा|चलेगा|चलेगी|चलो|चलिए|कर लो|कर लीजिए|ले लो|यही|वही|इस्तेमाल|यूज़|यूज)\s/;

// The speech engine often garbles "बुक कर दो" ("बोखर्डो", "बुकर्दो"), so a short answer is also matched by its consonants
// alone: कर द, as in कर दो and कर दीजिए.
const DO_IT = /[कखग]र[दड]/;
const consonants = (s: string) => s.replace(/[^\u0915-\u0939]/g, "");

// "okay wait", "book it later": agreeing words inside these are not a yes
const NOT_YET = /\s(wait|hold on|hang on|later|let me|(one|1|just a) (second|sec|minute|moment|min)|ruko|rukiye|baad mein|रुको|रुकिए|रुकिये|ठहरो|ठहरिए|बाद में|एक मिनट)\s/;
const A_QUESTION = /^ (is|are|was|what|which|why|how|when|where|who|does|did|will|am i|can i) /;
const spaced = (text: string) => ` ${text.toLowerCase().replace(/[,.!?।]/g, " ").replace(/\s+/g, " ").trim()} `;
/** They are stalling or asking something, so nothing they said agrees to anything. */
export function isNotAnAnswer(text: string): boolean {
  const t = spaced(text);
  return NOT_YET.test(t) || A_QUESTION.test(t);
}

/** "No" wins over "yes" when both are heard. A question ("shall I book it?") is neither: it may be SOMA's own voice. */
export function yesOrNo(text: string): "yes" | "no" | null {
  // "no problem, book it" agrees
  const t = spaced(text).replace(/ (no problem|no worries|not a problem|no issues?|why not)(?= )/g, " fine");
  if (NO.test(t)) return "no";
  if (isNotAnAnswer(text) && !/^\W*why not\W*$/i.test(text)) return null;
  if (/\s(shall|should i|क्या)\s/.test(t)) return null;
  if (/दू[ँं]/.test(t)) return null; // "shall I?" is SOMA's question, not an answer
  const heard = t.replace(/ good (morning|afternoon|evening|night|day|bye)(?= )/g, " ");
  return YES.test(heard) || YES_MORE.test(heard) || (t.trim().split(" ").length <= 6 && DO_IT.test(consonants(t))) ? "yes" : null;
}

// everything an English yes may be made of. One word from outside it ("how much", "but", "myself", "google") and it is not
// clear enough to book on.
const YES_WORDS = new Set(("yes yeah yea yep yup ya sure ok okay okey confirm confirmed correct right done fine perfect absolutely definitely great good sounds looks " +
  "all alright proceed go ahead do it please book that that's thats is this the my appointment booking slot time now then thank thanks you so for me i i'd i'm am " +
  "would like want to can could will kindly sir madam soma of course very much just and a an one with details " +
  "haan haa han ha ji theek thik hai sahi bilkul kar do dijiye den de karo karein karna " +
  "use go let let's lets us with work works will would that'll it's its take keep make agreed agree exactly totally certainly alright cool nice wonderful awesome excellent fantastic lovely " +
  "k kk ya yess yeahh old same number on in out well gonna going carry bet fine's chalega chalegi chalo chaliye lo lijiye yahi yehi wahi use").split(" "));
const HINDI_BUT = /(^|\s)(पर|लेकिन|मगर|क्या|कितना|कितनी|कितने|कौन|कब|कहाँ|कहां|क्यों|शायद|पता|सोच\S*)(\s|$)/;

/** A yes plain enough to book an appointment on. Stricter than yesOrNo: a doubt, a condition or a question is not one. */
export function clearYes(text: string): boolean {
  if (yesOrNo(text) !== "yes") return false;
  if (/\?\s*$/.test(text) && !/^\W*(can|could|will|would) you\b/i.test(text)) return false; // "ok?" asks
  const t = spaced(text).replace(/ (no problem|no worries|not a problem|no issues?|why not)(?= )/g, " fine");
  // the speech engine garbles Hindi too much to list its words, so there only doubts and questions are refused
  if (/[ऄ-ह]/.test(t)) return !HINDI_BUT.test(t.trim());
  return t.trim().split(" ").every((w) => YES_WORDS.has(w.replace(/[^a-z']/g, "")) || !/[a-z]/.test(w));
}

/** Which one of a list was picked: "2", "the second one", "दूसरा". Counted from 0. */
export function parseChoice(text: string, count: number): number | null {
  return latest(text, (part) => readChoice(part, count));
}

function readChoice(text: string, count: number): number | null {
  const t = plain(text);
  // the speech engine often writes "second one" as "2nd one"
  const ordinals = [/\bfirst\b|\b1st\b|\bpehl|पहल|फर्स्ट|फ़र्स्ट/, /\bsecond\b|\b2nd\b|\bdoosr|\bdusr|दूसर|दुसर|तुस्र|तूसर|दूस्र|सेकंड|सेकेंड/, /\bthird\b|\b3rd\b|\bteesr|तीसर|थर्ड/, /\bfourth\b|\b4th\b|चौथ|फोर्थ/, /\bfifth\b|\b5th\b|पांचव|पाँचव|फिफ्थ/];
  if (/\blast (one|1|doctor|option|time)(?![a-z0-9])|आखिरी|आख़िरी/.test(t) || /\bthe last\b\W*$/.test(t)) return count - 1;
  const word = ordinals.findIndex((o) => o.test(t));
  const number = t.match(/^\D*?(?:number|नंबर)?\s*(\d)(?:\D+\1)*\D*$/);
  const long = t.match(/^\D*?(?:number|नंबर)\s*(\d{2})\D*$/); // the button for the 10th time on a long list
  const index = word >= 0 ? word : long ? Number(long[1]) - 1 : number ? Number(number[1]) - 1 : -1;
  return index >= 0 && index < count ? index : null;
}
