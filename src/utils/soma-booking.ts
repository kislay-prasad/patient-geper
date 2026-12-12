// Booking by conversation: which doctor, which date, what time, which phone number, then a clear "yes". Nothing is booked
// before that yes, which follows the details and the note that they are shared with the hospital.
import { ApiError } from "../services/api-client";
import type { Booked, Doctor, Match, Request } from "../services/booking";
import { slotText } from "./booking-text";
import { asksForADoctorByName, namedDoctor } from "./soma-intent";
import { clearYes, digitsIn, isNotAnAnswer, parseChoice, parseDate, parseTime, periodOfDay, yesOrNo, type Period } from "./soma-parse";
import { romanise } from "./romanise";
import type { Lang, LineKey } from "./soma-words";

export interface Clinic {
  listingId: string;
  doctors: Doctor[];
  firstDate: string;
  lastDate: string;
  free: boolean;
  patientName: string;
  hospitalPhone: string | null;
  match: (date: string, time: string, doctor?: string) => Promise<Match>;
  book: (request: Request) => Promise<Booked>;
}

type Step = "doctor" | "date" | "time" | "phone" | "confirm";
export interface Draft {
  step: Step;
  free: boolean;
  doctor?: Doctor | null; // null: any doctor, or none are listed
  any?: boolean; // whoever is free at their time
  date?: string;
  time?: string;
  period?: Period; // "in the morning": SOMA offers the free times then
  slot?: string;
  offered?: string[]; // free times just suggested
  offeredBy?: string[]; // whose each of those is, when they were listed doctor by doctor
  phone?: string;
  old?: string; // the number they used before, offered so that they need not say it again
  part?: string; // the start of a phone number, when the patient paused half way
}

/** What to say (a recorded sentence) and what else to write under it. `draft` null: the booking is over. */
export interface Turn { say: LineKey; detail?: string; draft: Draft | null }

const t = (lang: Lang, en: string, hi: string) => (lang === "en" ? en : hi);
const numbered = (items: string[]) => items.map((item, i) => `${i + 1}. ${item}`).join("\n");
const doctorList = (clinic: Clinic) => numbered(clinic.doctors.map((d) => d.name));

const ANYONE = /\b(any ?one|any ?body|some ?one|any doctor|any of (them|the doctors)|whoever|whichever|who(('?s)| is| ever is)? (\w+ )?(free|available)|which (doctor|one) is (free|available)|(is|are) (there )?any ?(one|body|doctor)? ?(free|available)|(free|available) doctor|which(ever)? (of the )?doctors?|doctors? ((is|are) )?(free|available))\b|कोई भी|कौन (सा )?(डॉक्टर )?(फ्री|खाली|उपलब्ध|available)|\bkoi bhi\b/i;
/** "Anyone who is free": they leave the choice of doctor to SOMA. */
export const wantsAnyDoctor = (text: string) => ANYONE.test(text);

const BOOK_IT = /\bbook (it|this|that|me|for me|an?\b|the\b|my)|\b(want|like|need|wanna) to book\b|\b(this|that) (time|timing|slot)\b|बुक कर/i;
const A_WHY = /\bwhy\b|what (is|are|does)|क्यों|\bcancel/i;
/** What was said is about the appointment: asking to book, or, half way through one, a time, a date or a pick from the list. */
export function answersBooking(text: string, booking: boolean): boolean {
  if (A_WHY.test(text)) return false;
  if (BOOK_IT.test(text)) return true;
  return booking && (parseTime(text) !== null || parseDate(text) !== null || (text.trim().split(/\s+/).length <= 6 && parseChoice(text, 6) !== null));
}

// a day or a time: the 2 in "Tuesday at 2 pm" is not the second doctor
const saysWhen = (text: string) => parseTime(text) !== null || MONTH_SAID.test(text) || /\b(tomorrow|today|next week|(mon|tues|wednes|thurs|fri|satur|sun)day)\b/i.test(text);

function readDoctor(text: string, clinic: Clinic, asked: boolean): Doctor | null | undefined {
  const named = namedDoctor(text, clinic.doctors) ?? namedDoctor(romanise(text), clinic.doctors);
  if (named) return named;
  if (!asked) return undefined;
  if (/\bany\b/i.test(text)) return null;
  const choice = saysWhen(text) ? null : parseChoice(text, clinic.doctors.length);
  return choice === null ? undefined : clinic.doctors[choice];
}

/** Takes from the sentence whatever it says about the appointment. */
function fill(draft: Draft, text: string, clinic: Clinic): Draft {
  const next = { ...draft };
  const named = namedDoctor(text, clinic.doctors) ?? namedDoctor(romanise(text), clinic.doctors);
  if (named && next.any) { next.any = false; next.doctor = named; next.slot = undefined; next.offered = undefined; }
  else if (!named && clinic.doctors.length > 1 && wantsAnyDoctor(text) && next.doctor) { next.any = true; next.doctor = undefined; next.slot = undefined; }
  if (next.doctor === undefined) {
    next.doctor = readDoctor(text, clinic, next.step === "doctor");
    // "any one", "who is free": the one who is free at their time, found once the time is known
    if (!named && clinic.doctors.length > 1 && (wantsAnyDoctor(text) || next.doctor === null)) { next.any = true; next.doctor = undefined; }
  }
  // the "2nd" in "the 2nd one" picked a doctor: it is not the 2nd of the month
  const picked = next.step === "doctor" && !saysWhen(text) && parseChoice(text, clinic.doctors.length) !== null;
  if (!picked && (next.step !== "doctor" || next.doctor !== undefined || next.any || saysWhen(text))) {
    const date = parseDate(text, new Date(), next.step === "date");
    if (date && date !== next.date) { next.date = date; next.slot = undefined; next.offered = undefined; }
    const time = parseTime(text, next.step === "time" && !date); // the 23 in "23 December" is not 11 pm
    if (time) { next.time = time; next.period = undefined; next.slot = undefined; next.offered = undefined; }
    const period = time ? null : periodOfDay(text);
    if (period) { next.period = period; next.time = undefined; next.slot = undefined; next.offered = undefined; }
  }
  return next;
}

/** The day asked for has no appointments: these are on other days, and one has to be picked. */
function otherDays(draft: Draft, wanted: string, lang: Lang): Turn {
  const asked = slotText(wanted).split(",").slice(0, -1).join(",") || slotText(wanted);
  // with a doctor chosen, say plainly that it is that doctor who is not available, and that they are free on these days
  const who = draft.doctor?.name;
  const first = who
    ? t(lang, `${who} is not available on ${asked}. Nothing has been booked. ${who} is available on:`, `${who} ${asked} को उपलब्ध नहीं हैं। कुछ बुक नहीं हुआ है। ${who} इन दिनों उपलब्ध हैं:`)
    : t(lang, `Nothing is free on ${asked}. Nothing has been booked.`, `${asked} को कोई समय खाली नहीं है। कुछ बुक नहीं हुआ है।`);
  const detail = `${first}\n${numbered(draft.offered!.map(slotText))}`;
  return { say: "notThatDay", detail, draft };
}

/** Who is free on their day, and when: for a patient who does not mind which doctor. */
async function whoIsFree(draft: Draft, clinic: Clinic, lang: Lang): Promise<Turn> {
  const offered: string[] = [];
  const offeredBy: string[] = [];
  const lines: string[] = [];
  const others: string[] = [];
  for (const doctor of clinic.doctors) {
    const { slots } = await clinic.match(draft.date!, "00:00", doctor.doctor_id);
    const thatDay = slots.filter((s) => s.startsWith(draft.date!)).slice(0, 3);
    others.push(...slots);
    if (!thatDay.length) continue;
    lines.push(t(lang, `${doctor.name} is available at:`, `${doctor.name} इन समय पर खाली हैं:`));
    for (const slot of thatDay) { offered.push(slot); offeredBy.push(doctor.doctor_id); lines.push(`${offered.length}. ${slot.split("T")[1]}`); }
  }
  if (offered.length) {
    const day = slotText(offered[0]!).split(",")[0];
    return { say: "whoIsFree", detail: [day, ...lines].join("\n"), draft: { ...draft, doctor: undefined, step: "time", offered, offeredBy } };
  }
  const nearest = [...new Set(others)].sort().slice(0, 3);
  if (!nearest.length) return { say: "noTimes", draft: { ...draft, step: "date", date: undefined } };
  return otherDays({ ...draft, step: "time", offered: nearest, offeredBy: undefined }, `${draft.date}T00:00`, lang);
}

// the time asked of the hospital for each part of the day, and the hours that belong to it
const PERIODS: Record<Period, [string, number, number]> = { morning: ["09:00", 0, 12], afternoon: ["13:00", 12, 17], evening: ["17:00", 16, 24] };

/** The free times in the part of the day they named. If there are none, the closest ones, saying so. */
async function freeThen(draft: Draft, clinic: Clinic, lang: Lang): Promise<Turn> {
  const [anchor, from, until] = PERIODS[draft.period!];
  const found: Array<{ slot: string; doctor?: Doctor | null }> = [];
  for (const doctor of draft.any ? clinic.doctors : [draft.doctor]) {
    const { slots } = await clinic.match(draft.date!, anchor, doctor?.doctor_id);
    found.push(...slots.map((slot) => ({ slot, doctor })));
  }
  found.sort((a, b) => a.slot.localeCompare(b.slot));
  const hour = (slot: string) => Number(slot.split("T")[1]!.slice(0, 2));
  const then = found.filter((f) => f.slot.startsWith(draft.date!) && hour(f.slot) >= from && hour(f.slot) < until);
  const near = (slot: string) => `${slot.startsWith(draft.date!) ? 0 : 1}${slot}`;
  const picks = (then.length ? then : [...found].sort((a, b) => near(a.slot).localeCompare(near(b.slot)))).slice(0, 4);
  const next: Draft = { ...draft, period: undefined, step: "time", doctor: draft.any ? undefined : draft.doctor };
  if (!picks.length) return { say: "noTimes", draft: { ...next, step: "date", date: undefined } };
  const offered = picks.map((p) => p.slot);
  const offeredBy = draft.any ? picks.map((p) => p.doctor!.doctor_id) : undefined;
  const detail = numbered(picks.map((p) => `${slotText(p.slot)}${draft.any && p.doctor ? `, ${p.doctor.name}` : ""}`));
  if (!offered.some((s) => s.startsWith(draft.date!))) return otherDays({ ...next, offered, offeredBy }, `${draft.date}T00:00`, lang);
  return { say: then.length ? "freeThen" : "notFree", detail, draft: { ...next, offered, offeredBy } };
}

/** Asks for the first thing still missing, checking the time is free on the way. */
async function ask(draft: Draft, clinic: Clinic, lang: Lang, again: boolean): Promise<Turn> {
  if (draft.doctor === undefined && !draft.any) return { say: again ? "askDoctorAgain" : "askDoctor", detail: doctorList(clinic), draft: { ...draft, step: "doctor" } };
  if (!draft.date) return { say: again ? "askDateAgain" : "askDate", draft: { ...draft, step: "date" } };
  if (draft.date < clinic.firstDate || draft.date > clinic.lastDate) return { say: "badDate", draft: { ...draft, step: "date", date: undefined } };
  if (!draft.time && draft.period) return freeThen(draft, clinic, lang);
  if (!draft.time && draft.any) return whoIsFree(draft, clinic, lang);
  if (!draft.time) return { say: again ? "askTimeAgain" : "askTime", draft: { ...draft, step: "time" } };
  if (!draft.slot) {
    const wanted = `${draft.date}T${draft.time}`;
    const others: string[] = [];
    for (const doctor of draft.any ? clinic.doctors : [draft.doctor]) {
      const found = await clinic.match(draft.date, draft.time, doctor?.doctor_id);
      if (found.requested_available) return ask({ ...draft, doctor, slot: wanted, offered: undefined }, clinic, lang, false);
      others.push(...found.slots);
    }
    // closest first: on their day before other days
    const near = (slot: string) => `${slot.startsWith(draft.date!) ? 0 : 1}${slot}`;
    const offered = [...new Set(others)].sort((a, b) => near(a).localeCompare(near(b))).slice(0, 3);
    if (!offered.length) return { say: "noTimes", draft: { ...draft, step: "date", date: undefined, time: undefined } };
    const next: Draft = { ...draft, doctor: draft.any ? undefined : draft.doctor, step: "time", time: undefined, offered, offeredBy: undefined };
    // nothing at all on the day they asked for: say so plainly, so another day is never taken for theirs
    if (!offered.some((s) => s.startsWith(draft.date!))) return otherDays(next, wanted, lang);
    return { say: "notFree", detail: numbered(offered.map(slotText)), draft: next };
  }
  if (!draft.phone) {
    if (draft.old && !draft.part) return { say: "askOldPhone", detail: draft.old, draft: { ...draft, step: "phone" } };
    if (draft.part) return { say: "askPhoneMore", detail: draft.part, draft: { ...draft, step: "phone" } };
    return { say: again ? "askPhoneAgain" : "askPhone", draft: { ...draft, step: "phone" } };
  }
  const when = `${slotText(draft.slot)}${draft.doctor ? t(lang, ` with ${draft.doctor.name}`, `, ${draft.doctor.name}`) : ""}`;
  const detail = t(lang,
    `${when}\nName: ${clinic.patientName}\nPhone: ${draft.phone}\nIf you agree, your name and phone number are shared with your hospital.`,
    `${when}\nनाम: ${clinic.patientName}\nफ़ोन: ${draft.phone}\nहाँ कहने पर आपका नाम और फ़ोन नंबर अस्पताल को भेजा जाएगा।`);
  return { say: "confirm", detail, draft: { ...draft, step: "confirm" } };
}

// A mobile number has ten digits. Fewer means the patient paused, so SOMA keeps them and waits for the rest.
const FULL = 10;
const MOST = 15;

/** Adds the digits just said to the phone number. */
function hearPhone(draft: Draft, text: string): Draft {
  // "one second" is not the digit 1
  const digits = digitsIn(text.replace(/\b(one|1|just a|wait a) (second|sec|minute|moment|min)\b|एक मिनट/gi, " "));
  const plus = text.trim().startsWith("+") ? "+" : "";
  const before = draft.part ?? "";
  if (digits.length >= FULL && digits.length <= MOST) return { ...draft, phone: plus + digits, part: undefined };
  if (digits) {
    // said again from the start: "98765", then "98765 4321"
    const again = before !== "" && digits.length > before.length && digits.startsWith(before);
    const joined = !again && before.length + digits.length <= MOST ? before + digits : digits.slice(0, MOST);
    return joined.length >= FULL ? { ...draft, phone: joined, part: undefined } : { ...draft, phone: undefined, part: joined };
  }
  // a shorter number is accepted once the patient says that is all of it
  if (before.length >= 7 && /that'?s (all|it)|that is (all|it)|complete|बस|इतना ही|पूरा/i.test(text)) return { ...draft, phone: before, part: undefined };
  return draft;
}

const THE_OLD_ONE = /\b(old|same|previous|earlier|last one|before|existing)\b|पुराना|पुराने|वही|पहले वाला|\b(purana|wahi|vahi)\b/i;
const A_NEW_ONE = /\b(new|another|different|other|change)\b|नया|नए|दूसरा|बदल|\b(naya|dusra|doosra)\b/i;

/** The answer to "your old number, or a new one?". */
async function oldOrNew(draft: Draft, text: string, clinic: Clinic, lang: Lang): Promise<Turn> {
  const without = { ...draft, old: undefined };
  // a number said outright, even part of one, is the new one
  if (digitsIn(text).length >= 3) return ask(hearPhone(without, text), clinic, lang, false);
  const answer = yesOrNo(text);
  if (A_NEW_ONE.test(text)) return { say: "changePhone", draft: { ...without, step: "phone" } };
  if (THE_OLD_ONE.test(text) || answer === "yes") return ask({ ...without, phone: draft.old }, clinic, lang, false);
  if (answer === "no") return { say: "changePhone", draft: { ...without, step: "phone" } };
  return ask(draft, clinic, lang, true);
}

const MONTH_SAID = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|जनवरी|फरवरी|फ़रवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर/i;
const WRONG = /\b(wrong|mistake|incorrect|change|update|different|edit|fix|not (right|correct))\b|गलत|ग़लत|बदल|चेंज/i;
const ABOUT = {
  phone: /\b(phone|number|mobile|contact)\b|फ़ोन|फोन|नंबर|मोबाइल/i,
  doctor: /\b(doctor|dr)\b|डॉक्टर/i,
  date: /\b(date|day)\b|तारीख|दिन/i,
  time: /\btim(e|ing)\b|समय|टाइम/i,
};

/** The patient putting something right: "my phone number is wrong", "make it 11 o'clock". Null if this is not that. */
async function correction(draft: Draft, text: string, clinic: Clinic, lang: Lang): Promise<Turn | null> {
  const confirming = draft.step === "confirm";
  const answer = yesOrNo(text);
  const digits = digitsIn(text);
  const wrong = WRONG.test(text) || (confirming && answer === "no");

  // a whole new number, said at any point after the first one
  if (draft.phone && digits.length >= 7 && (confirming || ABOUT.phone.test(text))) {
    return ask(hearPhone({ ...draft, phone: undefined, part: undefined }, text), clinic, lang, false);
  }
  if (!confirming && !wrong) return null;
  const editing = wrong || answer !== "yes";

  const stalling = !wrong && isNotAnAnswer(text); // "is that the right number?" asks, it does not change anything
  if (editing && !stalling && ABOUT.phone.test(text) && (draft.phone || draft.part)) {
    return { say: "changePhone", draft: { ...draft, step: "phone", phone: undefined, part: undefined, old: undefined } };
  }
  const doctor = namedDoctor(text, clinic.doctors) ?? namedDoctor(romanise(text), clinic.doctors);
  const date = parseDate(text);
  const time = parseTime(text);
  const next = { ...draft };
  if (doctor && doctor.doctor_id !== draft.doctor?.doctor_id) { next.doctor = doctor; next.any = false; next.slot = undefined; }
  else if (!doctor && wantsAnyDoctor(text) && clinic.doctors.length > 1) return ask({ ...draft, any: true, doctor: undefined, slot: undefined, offered: undefined }, clinic, lang, false);
  if (date && date !== draft.date) { next.date = date; next.slot = undefined; }
  if (time && time !== draft.time) { next.time = time; next.slot = undefined; }
  const period = time ? null : periodOfDay(text);
  if (period) { next.period = period; next.time = undefined; next.slot = undefined; }
  if (next.doctor !== draft.doctor || next.date !== draft.date || next.time !== draft.time || next.period) return ask(next, clinic, lang, false);

  if (!editing || stalling) return null;
  if (ABOUT.doctor.test(text) && clinic.doctors.length > 1) return ask({ ...draft, any: false, doctor: undefined, slot: undefined }, clinic, lang, false);
  if (ABOUT.date.test(text)) return ask({ ...draft, date: undefined, slot: undefined }, clinic, lang, false);
  if (ABOUT.time.test(text)) return ask({ ...draft, time: undefined, slot: undefined, offered: undefined }, clinic, lang, false);
  return confirming && wrong ? { say: "askChange", draft } : null;
}

/** What the patient has told SOMA so far, for "what did I say?". */
export function summary(draft: Draft, lang: Lang): string {
  const when = draft.slot ? slotText(draft.slot) : [draft.date, draft.time].filter(Boolean).join(", ");
  return [
    draft.doctor && `${t(lang, "Doctor", "डॉक्टर")}: ${draft.doctor.name}`,
    when && `${t(lang, "When", "कब")}: ${when}`,
    (draft.phone ?? draft.part) && `${t(lang, "Phone", "फ़ोन")}: ${draft.phone ?? draft.part}`,
  ].filter(Boolean).join("\n");
}

/** `old`: the number the patient used before. They are asked whether to use it again. */
export async function startBooking(text: string, free: boolean, clinic: Clinic, lang: Lang, old?: string): Promise<Turn> {
  const only = clinic.doctors.length === 0 ? null : clinic.doctors.length === 1 ? clinic.doctors[0] : undefined;
  const draft = fill({ step: "date", free: free && clinic.free, doctor: only, old }, text, clinic);
  const turn = await ask(draft, clinic, lang, false);
  // say so when they asked for someone who is not there
  if (turn.say === "askDoctor" && asksForADoctorByName(text)) return { ...turn, say: "askDoctorAgain" };
  return turn;
}

export async function continueBooking(draft: Draft, text: string, clinic: Clinic, lang: Lang): Promise<Turn> {
  // "stop" only as a command: the speech engine can hear "Doctor Rohan" as "Stop the Rohan"
  if (/\b(cancel|never ?mind|forget it|rehne do|rahne do)\b|\bstop(?=\W*$| (it|this|that|now|please|booking|the booking)\b)|रद्द|कैंसल|कैन्सल|रहने दो|रहने दीजिए|छोड़/i.test(text)) return { say: "cancelled", draft: null };

  const fixed = await correction(draft, text, clinic, lang);
  if (fixed) return fixed;

  if (draft.step === "confirm") {
    if (!clearYes(text)) return ask(draft, clinic, lang, false);
    try {
      const booked = await clinic.book({
        listing_id: clinic.listingId, starts_at: draft.slot!, name: clinic.patientName, phone: draft.phone!, consent: true,
        doctor_id: draft.doctor?.doctor_id, free_consultation: draft.free,
      });
      const call = clinic.hospitalPhone ? t(lang, `Call ${clinic.hospitalPhone}`, `${clinic.hospitalPhone} पर कॉल करके`) : t(lang, "Contact your hospital", "अस्पताल से संपर्क करके");
      const detail = t(lang,
        `Reference code: ${booked.reference}\n${slotText(booked.starts_at)}\n${booked.sending_to_hospital ? "We are sending your request to your hospital." : "Your hospital is not yet notified automatically."} ${call} to confirm, change or cancel.`,
        `रेफ़रेंस कोड: ${booked.reference}\n${slotText(booked.starts_at)}\n${booked.sending_to_hospital ? "आपका अनुरोध अस्पताल को भेजा जा रहा है।" : "अस्पताल को अभी अपने-आप सूचना नहीं जाती।"} ${call} पक्का कीजिए।`);
      return { say: "booked", detail, draft: null };
    } catch (e) {
      // another time would fail too: the number is what has to change
      if (e instanceof ApiError && e.detail === "too_many_bookings") return { say: "tooManyBookings", draft: { ...draft, step: "phone", phone: undefined, part: undefined, old: undefined } };
      return { say: "bookingFailed", draft: { ...draft, step: "time", time: undefined, slot: undefined } };
    }
  }

  if (draft.step === "phone" && draft.old && !draft.phone && !draft.part) return oldOrNew(draft, text, clinic, lang);

  if (draft.step === "phone") {
    const heard = hearPhone(draft, text);
    return ask(heard, clinic, lang, heard === draft);
  }

  // one of the free times just offered: "the second one", its time, or "yes" to the first
  if (draft.step === "time" && draft.offered) {
    const take = (slot: string) => {
      const theirs = clinic.doctors.find((d) => d.doctor_id === draft.offeredBy?.[draft.offered!.indexOf(slot)]);
      const who = theirs ? { doctor: theirs, any: false } : {};
      return ask({ ...draft, ...who, slot: draft.any ? undefined : slot, date: slot.split("T")[0], time: slot.split("T")[1], offered: undefined, offeredBy: undefined }, clinic, lang, false);
    };
    const sameDay = draft.offered.some((s) => s.startsWith(draft.date!));
    const time = parseTime(text);
    const date = parseDate(text);
    // "the earliest", "the soonest one": the first they were offered
    if (/\b(earliest|soonest|nearest|first available|next available)\b/i.test(text)) return take(draft.offered[0]!);
    // a time on its own ("9:30") when only one of the offered days has it
    if (time && !date) {
      const same = draft.offered.filter((s) => s.endsWith(time));
      if (same.length === 1) return take(same[0]!);
    }
    // a day on its own ("Monday", "the 21st"): its only time, or the times of that day to choose from
    const dayName = (s: string) => ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][new Date(`${s.split("T")[0]}T00:00:00Z`).getUTCDay()]!;
    const byName = draft.offered.filter((s) => new RegExp(`\\b${dayName(s)}\\b`, "i").test(text));
    if (!time && (date || byName.length)) {
      const that = byName.length ? byName : draft.offered.filter((s) => s.startsWith(date!));
      if (that.length === 1) return take(that[0]!);
      if (that.length > 1) return { say: "freeThen", detail: numbered(that.map(slotText)), draft: { ...draft, offered: that, offeredBy: draft.offeredBy ? that.map((s) => draft.offeredBy![draft.offered!.indexOf(s)]!) : undefined } };
    }
    const named = draft.offered.find((s) => (time || date) && (!time || s.endsWith(time)) && (!date || s.startsWith(date)) && (date || sameDay));
    if (named && time) return take(named);
    // "2 pm" and "1st December" are a time and a date, not the second or the first on the list
    if (!time && !MONTH_SAID.test(text)) {
      const choice = parseChoice(text, draft.offered.length);
      if (choice !== null) return take(draft.offered[choice]);
      // a plain "yes" never moves them to a day they did not ask for
      if (!date && yesOrNo(text) === "yes") return sameDay ? take(draft.offered[0]) : otherDays(draft, `${draft.date}T00:00`, lang);
    }
  }

  const next = fill(draft, text, clinic);
  const understood = next.any !== draft.any || next.doctor !== draft.doctor || next.date !== draft.date || next.time !== draft.time || next.period !== draft.period;
  return ask(next, clinic, lang, !understood);
}
