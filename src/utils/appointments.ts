// Working out "today", "tomorrow" and "in 3 days" for the appointments kept on this device. An appointment time is the
// hospital's own clock ("2026-12-13T10:00" in its time zone), so "now" is read on that clock too.
import type { Booked } from "../services/booking";
import { saveAppointment, type SavedAppointment } from "./soma-settings";
import { slotText } from "./booking-text";

/** Keeps a booking that has just been made, for the signed-in patient, on this device. */
export const rememberBooked = (patientId: string | undefined, b: Booked) =>
  saveAppointment(patientId, { reference: b.reference, hospital: b.hospital_name, starts_at: b.starts_at, timezone: b.timezone });

/** The time now on the hospital's clock, written like an appointment time: "2026-12-12T09:30". */
export function wallNow(timezone: string, now: Date): string {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: timezone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(now).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  } catch {
    return now.toISOString().slice(0, 16);
  }
}

const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

export interface Coming { item: SavedAppointment; away: number; when: string; time: string }

/** The appointments still to come, soonest first. `away` is the number of days from today (0 = today). */
export function upcoming(items: SavedAppointment[], now: Date): Coming[] {
  return items
    .map((item) => ({ item, here: wallNow(item.timezone, now) }))
    .filter(({ item, here }) => item.starts_at.slice(0, 16) >= here)
    .map(({ item, here }) => ({ item, away: days(here.slice(0, 10), item.starts_at.slice(0, 10)), when: slotText(item.starts_at.slice(0, 16)), time: item.starts_at.slice(11, 16) }))
    .sort((a, b) => a.item.starts_at.localeCompare(b.item.starts_at));
}

export const dayWord = (away: number, lang: "en" | "hi") =>
  lang === "hi" ? (away === 0 ? "आज" : away === 1 ? "कल" : `${away} दिन बाद`) : away === 0 ? "today" : away === 1 ? "tomorrow" : `in ${away} days`;

export interface AppointmentNotice { key: string; near: boolean; title: string; text: string; ref: string }

/** What the bell shows: a reminder for today and tomorrow, and a plain line for the ones further off. */
export function appointmentNotices(items: SavedAppointment[], now: Date): AppointmentNotice[] {
  return upcoming(items, now).slice(0, 3).map(({ item, away, when, time }) => ({
    key: `a-${item.reference}-${away <= 1 ? away : "later"}`,
    near: away <= 1,
    title: away <= 1 ? `Reminder: your appointment is ${dayWord(away, "en")} at ${time}` : `Your appointment is ${dayWord(away, "en")}`,
    text: `${when} at ${item.hospital}`,
    ref: item.reference,
  }));
}

/** SOMA's answer to "when is my appointment?" */
export function appointmentAnswer(items: SavedAppointment[], now: Date, lang: "en" | "hi"): string {
  const next = upcoming(items, now);
  if (!next.length) return lang === "hi" ? "इस डिवाइस पर मुझे आपका कोई आने वाला अपॉइंटमेंट नहीं दिखता। क्या मैं एक बुक कर दूँ?" : "I don't see an upcoming appointment saved on this device. Would you like me to book one?";
  const lines = next.slice(0, 3).map((c) => lang === "hi"
    ? `${dayWord(c.away, "hi")}, ${c.when}, ${c.item.hospital}।`
    : `${c.away <= 1 ? `${dayWord(c.away, "en")[0]!.toUpperCase()}${dayWord(c.away, "en").slice(1)}: ` : ""}${c.when} at ${c.item.hospital}.`);
  const first = next[0]!;
  // the first sentence is what is spoken, so it carries the day, the date and the time, and where
  const one = lang === "hi"
    ? `${dayWord(first.away, "hi")}, ${first.when}, ${first.item.hospital} में`
    : `${dayWord(first.away, "en")}, on ${first.when}, at ${first.item.hospital}`;
  const head = lang === "hi"
    ? (next.length === 1 ? `आपका अपॉइंटमेंट ${one} है।` : `आपके ${next.length} अपॉइंटमेंट हैं। अगला ${one} है।`)
    : (next.length === 1 ? `You have an appointment ${one}.` : `You have ${next.length} upcoming appointments. The next is ${one}.`);
  if (next.length === 1) return head;
  return `${head}\n${lines.join("\n")}`;
}

const ASKS = /\b(when|what (day|date|time)|which (day|date)|do i have|have i (got|booked)|did i (book|make)|any|next|is my)\b[^.?!]*\b(appointments?|bookings?|consultations?)\b|\b(my|the) (next )?(appointments?|bookings?)\b[^.?!]*\b(when|what (day|date|time)|tomorrow|today)\b/i;
const HINDI = /(अपॉइंटमेंट|अपॉइन्टमेंट|बुकिंग)[^।?]*(कब|कौन सा दिन|कौन सी तारीख|कितने बजे|है क्या)|(कब|कितने बजे)[^।?]*(अपॉइंटमेंट|अपॉइन्टमेंट|बुकिंग)/;
const RECALLS = /\b(forgot|forgotten|what was|when was|when did (?:we|i)|when we booked|when i booked|did we book|remind me (?:when|what|about|of)|tell me (?:when|what|about) my)\b[^.?!]*\b(appointments?|bookings?|booked|book|consultations?)\b/i;
const HINDI_FORGOT = /(भूल|याद)[^।?]*(अपॉइंटमेंट|अपॉइन्टमेंट|बुकिंग|बुक)|(अपॉइंटमेंट|अपॉइन्टमेंट|बुकिंग)[^।?]*(भूल|याद)/;
const BOOKING_WORDS = /\b(book|make|schedule|fix|set up|cancel|change|reschedule|want|need|would like)\b/i;

/** "when is my appointment?", "do I have an appointment tomorrow?". Asking to book or change one is not a question about it. */
export function asksMyAppointment(text: string): boolean {
  const said = text.trim();
  if (!said || said.length > 100) return false;
  if (/[\u0900-\u097F]/.test(said)) return HINDI.test(said) || HINDI_FORGOT.test(said);
  // "I forgot my date", "remind me the time": with no other word to say what it is about, it is the appointment
  if (/\b(forgot|forgotten|forget|remind me|when was)\b[^.?!]*\b(date|day|time|timing|slot)\b/i.test(said) && !/birth|dob|password|code|sign.?in|report|test|result|medicine|tablet/i.test(said) && !/\bforget it\b/i.test(said)) return true;
  // "I forgot when we booked the appointment", "remind me when my appointment is": they have one, they want to hear when
  if ((RECALLS.test(said) || /\b(?:what|which) (?:time|day|date) did (?:we|i) book\b/i.test(said)) && !/\bforget it\b/i.test(said)) return true;
  if (BOOKING_WORDS.test(said) && !/\b(when|what (day|date|time)|do i have|did i|have i)\b/i.test(said)) return false;
  return ASKS.test(said);
}
