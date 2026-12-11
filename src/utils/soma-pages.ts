// Which page of the portal the patient is asking to be taken to, if any.

export interface Page { to: string; name: string }

// words that ask to be taken somewhere
const GO = /\b(go|take me|open|bring me|navigate|visit|switch to)\b|\bpage\b|खोल|ले चल|ले जा|पर जा|पेज/;
// enough for a page that has nothing else to do with it: "I want to change my settings"
const WANT = /\b(show|want|need|see|change|find|where|how)\b|चाहिए|चाहता|चाहती|बदल|दिखा|जाना/;

// the more specific comes first: "privacy settings" is the privacy page.
// `onlyGo`: SOMA answers "show my reports" itself, so these need clearer words
const PAGES: Array<Page & { says: RegExp; onlyGo?: boolean }> = [
  { to: "/portal/privacy", name: "Privacy & Consent", says: /\bprivacy\b|\bconsent\b|प्राइवेसी|गोपनीयता/ },
  { to: "/portal/settings", name: "Settings", says: /\bsettings?\b|सेटिंग/ },
  { to: "/portal/profile", name: "Profile", says: /\bprofile\b|प्रोफ़ाइल|प्रोफाइल/ },
  { to: "/portal/support", name: "Support", says: /\bsupport\b|सपोर्ट/ },
  { to: "/portal/timeline", name: "Genetic Timeline", says: /\btimeline\b|टाइमलाइन/ },
  { to: "/portal/trends", name: "Health Insights", says: /\b(health )?insights?\b|\btrends\b|इनसाइट/ },
  { to: "/portal/reports", name: "Reports Archive", says: /\breports?\b|रिपोर्ट/, onlyGo: true },
  { to: "/portal/tests", name: "My Tests", says: /\bmy tests?\b|\btests? page\b|मेरे टेस्ट/, onlyGo: true },
  { to: "/portal/dashboard", name: "Laboratory", says: /\bdashboard\b|\bhome\b|\blab(oratory)?\b|डैशबोर्ड|होम|लैब|प्रयोगशाला/, onlyGo: true },
];

export function pageAsked(text: string): Page | null {
  const said = text.toLowerCase();
  const justTheName = said.trim().split(/\s+/).length <= 2;
  const found = PAGES.find((p) => p.says.test(said) && (GO.test(said) || (!p.onlyGo && (justTheName || WANT.test(said)))));
  return found ? { to: found.to, name: found.name } : null;
}
