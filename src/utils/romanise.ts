// Hindi words spelled roughly in English letters: for lip movement (the face only reads English letters) and for matching a
// doctor's name. Never shown or spoken.
const VOWELS: Record<string, string> = { "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ऋ": "ri", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o" };
const SIGNS: Record<string, string> = { "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "्": "" };
const CONSONANTS: Record<string, string> = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "f", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "ळ": "l", "व": "v",
  "श": "sh", "ष": "sh", "स": "s", "ह": "h",
};

export function romanise(word: string): string {
  const letters = [...word.normalize("NFD").replace(/़/g, "")];
  return letters.map((c, i) => {
    if (c in CONSONANTS) {
      const next = letters[i + 1];
      const vowel = next !== undefined && !(next in SIGNS) && /[ऀ-ॣ]/.test(next);
      return CONSONANTS[c] + (vowel ? "a" : "");
    }
    if (c in VOWELS) return VOWELS[c];
    if (c in SIGNS) return SIGNS[c];
    if (c === "ं" || c === "ँ") return "n";
    if (c === "ः") return "h";
    return /[ऀ-ॿ]/.test(c) ? "" : c;
  }).join("");
}
