/** "I want to go with the visual assistant", "switch to the chatbot", "voice assistant पर जाओ": which of SOMA's three ways of talking they asked for. */
export type Way = "visual" | "voice" | "chat";

const ASK = /\b(switch|change|go|move|turn|talk|speak|use|open|start|want|wanna|like|let'?s|lets|take me|put|show|bring|activate|enable|try|prefer|swap|back)\b/i;
const NOUNS: Array<[Way, RegExp]> = [
  ["visual", /\b(visual|virtual|video|avatar|face)\b( ?(assistant|mode|one|version|helper))?|\b(ved|ira)\b/i],
  ["voice", /\b(voice|hologram|talking|speaking|sound)\b( ?(assistant|mode|one|version|ball))|\bvoice\b/i],
  ["chat", /\b(chat ?bot|chat ?box|chat|text|typing|type)\b( ?(assistant|mode|one|version|bot|window))?/i],
];
const HINDI: Array<[Way, RegExp]> = [
  ["visual", /(विज़ुअल|विजुअल|वर्चुअल|वीडियो|विज़ुअल|चेहरा|वेद|इरा)/],
  ["voice", /(वॉइस|वॉयस|आवाज़|आवाज)/],
  ["chat", /(चैट ?बॉट|चैट|टाइप|लिखकर)/],
];
const HINDI_ASK = /(जाओ|जाइए|चलो|चलिए|खोलो|खोलिए|चालू|शुरू|बदल|स्विच|पर चल|में चल|से बात|चाहिए|चाहता|चाहती|करो|कीजिए|कर दो)/;
// a question about one of them, not a request to move: "what is the chat for", "can I type my reports"
const ABOUT = /^\W*(what|why|how|who|when|where|which|is|are|does|do|did|can i|could i)\b/i;

export function switchTo(text: string): Way | null {
  const said = text.trim();
  if (!said || said.length > 90) return null;
  if (ABOUT.test(said) && !/\b(switch|change|go|turn on|turn off)\b/i.test(said)) return null;
  if (/[\u0900-\u097F]/.test(said)) {
    if (!HINDI_ASK.test(said)) return null;
    for (const [way, noun] of HINDI) if (noun.test(said)) return way;
    return null;
  }
  if (!ASK.test(said)) return null;
  // "talk to the voice assistant" must be voice, not "talk" the verb: only a noun phrase counts
  for (const [way, noun] of NOUNS) if (noun.test(said)) return way;
  return null;
}
