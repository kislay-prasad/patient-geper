// "Hey Soma": the words that wake SOMA. Speech-to-text spells a name in many ways ("Hey Sooma", "Hey Sona", "Hey so
// much", "हे सोमा"), so anything that SOUNDS like it counts, but only at the very start of what was said.
import { romanise } from "./romanise";

const GREETING = /^(hey|hay|hei|he|hai|hi|hello|ok|okay|a|ay|aye|eh|yo|haye|hey+)$/;
// the name on its own, or run together with the greeting ("Kisoma")
const NAME = /^(hey|hi|hay|a|i|ki|ok)?(soma|somaa|somah|sooma|somma|sohma|soama|saoma|sauma|shoma)$|^suma$/;
// after "hey", looser spellings are safe
const LIKE_NAME = /^(s|sh|z)(o|oo|oa|oh|ou|au|aw|u|a)(m|mm|n|nn|nm)(a|aa|ah|er|ar|om|y|an)?$|^(so ?much|so ?ma|so ?mom|so ?man|so ?maam|so ?on|sho ?ma|show ?ma|show ?man|sir ?ma|some ?a|so ?more|swamm?a)$/;

// "Hey Soma" is also heard as "Hey, summary". With nothing after it, that is the patient calling, not asking for one
const MISHEARD = /^(summary|summery|sumary|sumari|somari|samari)$/;

const plain = (word: string) => {
  const sound = /[ऄ-ह]/.test(word) ? romanise(word) : word;
  return sound.toLowerCase().replace(/[^a-z]/g, "");
};

/** What was said after "Hey Soma" ("" if nothing), or null if SOMA was not called. */
export function afterWake(text: string): string | null {
  const words = [...text.matchAll(/[^\s,.!?।-]+/g)];
  const said = words.slice(0, 3).map((w) => plain(w[0]));
  const rest = (used: number) => {
    const last = words[used - 1]!;
    return text.slice(last.index + last[0].length).replace(/^[\s,.!?।-]+/, "").trim();
  };
  if (!said.length) return null;
  if (NAME.test(said[0]!)) return rest(1);
  if (!GREETING.test(said[0]!) || !said[1]) return null;
  if (words.length === 2 && MISHEARD.test(said[1])) return "";
  if (said[2] && LIKE_NAME.test(`${said[1]} ${said[2]}`)) return rest(3);
  return LIKE_NAME.test(said[1]) ? rest(2) : null;
}
