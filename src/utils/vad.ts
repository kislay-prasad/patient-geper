// Decides from loudness alone when someone starts and stops talking. No model, nothing to download.
const END_SILENCE_MS = 700; // this much quiet ends a sentence
const MIN_VOICE_MS = 400; // shorter than this is a cough or a click, not speech
const MAX_MS = 12_000; // keeps the upload under the proxy's 1 MB limit

export class Segmenter {
  private floor = 0.005; // background noise level, learned while nobody talks
  private active = false;
  private loud = 0;
  private quiet = 0;
  private voiced = 0;
  private total = 0;
  private quietBelow = 0.012;

  reset() {
    this.active = false;
    this.loud = this.quiet = this.voiced = this.total = 0;
  }

  /**
   * `level`: loudness (RMS, 0 to 1) of one frame of `ms` milliseconds. `speaking`: the assistant is talking.
   * "start": someone began; "end": send what was said; "discard": it was only noise.
   */
  push(level: number, ms: number, speaking: boolean): "start" | "end" | "discard" | null {
    if (!this.active) {
      // while the assistant talks, ask for a louder, longer sound, so its own voice does not interrupt it
      const threshold = speaking ? Math.max(0.06, this.floor * 7) : Math.max(0.015, this.floor * 3);
      if (level <= threshold) {
        this.loud = Math.max(0, this.loud - ms / 2); // speech has short dips between syllables
        if (!speaking) this.floor += (level - this.floor) * 0.05;
        return null;
      }
      this.loud += ms;
      if (this.loud < (speaking ? 280 : 120)) return null;
      this.active = true;
      this.voiced = this.total = this.loud;
      this.quiet = 0;
      this.quietBelow = Math.max(0.012, this.floor * 2);
      return "start";
    }
    this.total += ms;
    if (level > this.quietBelow) { this.voiced += ms; this.quiet = 0; } else this.quiet += ms;
    if (this.quiet < END_SILENCE_MS && this.total < MAX_MS) return null;
    const real = this.voiced >= MIN_VOICE_MS;
    this.reset();
    return real ? "end" : "discard";
  }
}

// what the speech engine writes when there was only noise: "you", "BEEP", "[Music]", one word over and over
const NOISE_WORD = /^(you|beep|uh+|um+|hm+|mm+|ah+|oh|the)$/;

/** True when the words are the speech engine's guess at a sound that was not speech. */
export function isNoise(heard: string): boolean {
  const words = heard.toLowerCase().replace(/[\[(][^\])]*[\])]/g, " ").match(/[\p{L}\p{M}\p{N}']+/gu) ?? [];
  if (!words.length) return true;
  if (words.every((w) => NOISE_WORD.test(w))) return true;
  // "2. 2. 2." is a patient repeating their choice; six of the same word is not
  return words.length >= 6 && new Set(words).size === 1 && !/\p{N}/u.test(words[0]!);
}

const ANSWERING = new Set(["yes", "okay", "ok", "it", "confirm", "haan", "हाँ", "हां", "जी", "ठीक", "दो", "ओके", "यस"]);

/** True when what was heard is mostly the sentence the assistant is saying: its own voice from the speakers. */
export function isEcho(heard: string, said: string): boolean {
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{M}']+/gu) ?? [];
  const own = new Set(words(said));
  const got = words(heard);
  // a word or two is an answer ("yes", "Monday"), even if SOMA used the same word
  if (got.length < 3) return false;
  // so is a short command with a word SOMA did not say: "okay book it", "अपॉइंटमेंट बुक कर दो"
  if (got.length <= 5 && got.some((w) => ANSWERING.has(w) && !own.has(w))) return false;
  return got.filter((w) => own.has(w)).length / got.length >= 0.6;
}
