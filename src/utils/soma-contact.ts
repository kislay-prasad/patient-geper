// "Show me the number", "where is the hospital?", "अस्पताल का नंबर दिखाओ". Answered from the hospital's own details, which
// are put on the screen to tap, copy or open in Google Maps. Hearing a number read out once is not enough to dial it.
import { directory, type Hospital } from "../services/directory";
import { patient } from "../services/patient";
import type { Lang } from "./soma-words";

// "show me Blair's report", "my mother's results": SOMA only ever opens the patient's own
const SOMEONE_ELSES = /\b(someone|somebody|anyone|anybody) else'?s?\b|\b(another|other|different) (patient|person|people)\b|\bmy (mother|mom|father|dad|wife|husband|son|daughter|brother|sister|friend|neighbou?r|colleague|boss)'?s?\b.{0,20}\b(reports?|results?|tests?)\b|\b(?!(?:doctor|dr|hospital|lab|laboratory|clinic|today|yesterday|this|that|what|here|there|it|who|how|where|when)\b)[a-z]{3,}'s (reports?|results?|tests?)\b|किसी (और|दूसरे) (की|का) (रिपोर्ट|रिज़ल्ट|टेस्ट)/i;
export const asksForSomeoneElses = (text: string) => SOMEONE_ELSES.test(text);

export type Wanted = "phone" | "location" | "email" | "all";

export interface Contact { name: string; phone: string | null; email: string | null; address: string | null }

// numbers and addresses that are not the hospital's: the patient's own, a booking choice, a reference
const NOT_THE_HOSPITALS = /\d{5,}|\bmy (own )?((phone|mobile|contact) )?number\b|\b(old|new|another|different) ((phone|mobile) )?number\b|\b(reference|ref|order|report|id) number\b|\bnumber of\b|\bnumber (one|two|three|four|five|\d)\b|\bmy (home |e-?mail )?address\b|मेरा (फ़ोन |फोन )?नंबर|(पुराना|नया) नंबर/i;
const LOCATION = /\bnumber (and|&) (the )?(location|address|map)\b|\bwhere('s| is| are)\b.{0,20}\b(hospital|lab|laboratory|clinic)\b|\b(hospital|lab|laboratory|clinic)('s)? (location|address|map)\b|\b(location|address|directions?)\b.{0,20}\b(hospital|lab|laboratory|clinic)\b|\b(show|give|display|tell|open|see|what('s| is)|whats)\b.{0,25}\b(location|directions?|(?<!e-?mail )address|map)\b|\bgoogle maps?\b|\b(on|in) the map\b|\bhow (do|can) i (get|reach|go)( to)? (the |my )?(hospital|lab|clinic|there)\b|(अस्पताल|हॉस्पिटल|लैब).{0,15}(कहाँ|कहां|पता|लोकेशन|एड्रेस)|(लोकेशन|एड्रेस|नक्शा|मैप) (दिखा|बता|खोल|भेज)|\b(hospital|lab) (kahan|kidhar|ka (pata|address|location))\b|\b(location|address|map) (dikha\w*|batao|bataiye|bhejo)\b/i;
const PHONE = /\b(phone|telephone|contact|hospital'?s?|lab'?s?|laboratory'?s?|clinic'?s?|their) ((phone|contact|mobile) )?number\b|\b(show|display|give|tell|send|see|read|repeat|say|what('s| is)|whats|where('s| is)|want|need)\b.{0,30}\bnumber\b|\bnumber\b.{0,25}\b(display\w*|show\w*|screen|type|copy|dial|call|again)\b|\b(call|phone|ring|dial) (the |my )?(hospital|lab|laboratory|clinic|them)\b|नंबर.{0,10}(दिखा|बता|दीजिए|क्या|चाहिए|लिख)|(अस्पताल|हॉस्पिटल|लैब|उनका|फ़ोन|फोन).{0,15}नंबर|\bnumber (dikha\w*|batao|bataiye|do|dijiye|kya|chahiye|likh\w*)\b|\b(hospital|lab) ka (phone )?number\b/i;
const EMAIL = /\b(hospital|lab|laboratory|clinic|their)('s)? e-?mail\b|\b(show|give|display|what('s| is)|whats)\b.{0,25}\be-?mail\b/i;
const ALL = /\bcontact (details|info\w*)\b|\bhow (do|can|to) (i )?(contact|reach) (the |my )?(hospital|lab|laboratory|clinic|them)\b|\b(contact|get in touch with) (the |my )?(hospital|lab|laboratory|clinic)\b|(अस्पताल|हॉस्पिटल|लैब) से (संपर्क|कॉन्टैक्ट)/i;
const A_HOSPITAL = /\b(hospital|lab|laboratory|clinic)\b|अस्पताल|हॉस्पिटल|लैब/i;

/**
 * Which of the hospital's details are being asked for, or null. `givingPhone`: SOMA has just asked for the patient's
 * number, so "number" is about theirs unless they name the hospital.
 */
export function contactAsked(text: string, givingPhone = false): Wanted | null {
  if (NOT_THE_HOSPITALS.test(text)) return null;
  const wanted = LOCATION.test(text) ? (PHONE.test(text) ? "all" : "location") : PHONE.test(text) ? "phone" : EMAIL.test(text) ? "email" : ALL.test(text) ? "all" : null;
  return wanted && givingPhone && !A_HOSPITAL.test(text) ? null : wanted;
}

const country = (code: string) => {
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code; } catch { return code; }
};

/** The signed-in patient's hospital. The address comes from the public directory, if exactly one listing has its name. */
export async function loadContact(signal: AbortSignal = new AbortController().signal): Promise<Contact> {
  const account = await patient.getAccount(signal);
  const name = account.organisation_name;
  let listing: Hospital | null = null;
  try {
    const matches = (await directory.search({ q: name }, signal)).items.filter((h) => h.name === name);
    if (matches.length === 1) listing = await directory.hospital(matches[0]!.listing_id, signal);
  } catch { /* the directory is away: the phone number still shows */ }
  const h = listing;
  const address = h?.address_line1 ? [h.address_line1, h.address_line2, [h.city, h.postal_code].filter(Boolean).join(" "), h.region, country(h.country)].filter(Boolean).join(", ") : null;
  return { name, phone: account.organisation_phone || h?.phone || null, email: account.organisation_email || h?.email || null, address };
}

/** Opens the hospital in Google Maps. Only the hospital's name and address go into it, nothing about the patient. */
export const mapsLink = (c: Contact) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.name}, ${c.address ?? ""}`)}`;

/** Which details to put on the screen: only the ones asked for. "all" is for "how do I contact them?" */
export const partsWanted = (wanted: Wanted) => ({ phone: wanted === "phone" || wanted === "all", email: wanted === "email" || wanted === "all", address: wanted === "location" || wanted === "all" });

/** Whether the hospital has recorded any of what was asked for. If not, there is nothing to show. */
export const hasWanted = (c: Contact, wanted: Wanted) => {
  const parts = partsWanted(wanted);
  return Boolean((parts.phone && c.phone) || (parts.email && c.email) || (parts.address && c.address));
};

/** What SOMA says, one sentence each. */
export function contactAnswer(c: Contact, wanted: Wanted, lang: Lang): string[] {
  const hi = lang === "hi";
  const phone = c.phone
    ? (hi ? `${c.name} का फ़ोन नंबर है ${c.phone}।` : `The phone number for ${c.name} is ${c.phone}.`)
    : (hi ? `${c.name} का फ़ोन नंबर पोर्टल में नहीं है।` : `The portal doesn't have a phone number for ${c.name}.`);
  const where = c.address
    ? (hi ? `${c.name} का पता है ${c.address}।` : `${c.name} is at ${c.address}.`)
    : (hi ? `${c.name} का पता पोर्टल में नहीं है।` : `The portal doesn't have an address for ${c.name}.`);
  const email = c.email
    ? (hi ? `उनका ईमेल है ${c.email}।` : `Their email is ${c.email}.`)
    : (hi ? "उनका ईमेल पोर्टल में नहीं है।" : "The portal doesn't have an email address for them.");
  const said = wanted === "phone" ? [phone] : wanted === "location" ? [where] : wanted === "email" ? [email] : [phone, where];
  const shown = hasWanted(c, wanted) ? [hi ? "मैंने इसे स्क्रीन पर दिखा दिया है।" : "I've put it on the screen."] : [];
  return [...said, ...shown];
}
