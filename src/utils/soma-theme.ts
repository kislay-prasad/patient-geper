/** "make it dark", "turn on the light mode", "डार्क मोड चालू करो": which look of the page they asked for. */
export type Look = "dark" | "light";

const ASK = /\b(make|turn|switch|change|set|go|put|use|give|want|wanna|need|like|enable|activate|apply|show|bring|let'?s)\b/i;
const OFF = /\b(turn|switch|put) (it |this |the \w+ )?(mode )?off\b|\b(turn|switch) off\b|\bdisable\b|\bstop\b/i;
const MODE = /\b(dark|light|night|day) ?(mode|theme)\b/i;
const HI_DARK = /(डार्क|अंधेरा|अँधेरा|रात वाला|नाइट)/;
const HI_LIGHT = /(लाइट मोड|लाइट थीम|उजाला|रोशनी वाला|डे मोड|सफेद|सफ़ेद)/;
const HI_ASK = /(करो|कीजिए|कर दो|चालू|लगाओ|चाहिए|चाहता|चाहती|बदलो|बदल दो|चलाओ|ऑन)/;
const ABOUT = /^\W*(what|why|how|who|when|where|which|is|are|does|do|did|can i|could i)\b/i;

export function lookAsked(text: string): Look | null {
  const said = text.trim();
  if (!said || said.length > 90) return null;
  if (/[\u0900-\u097F]/.test(said)) {
    if (!HI_ASK.test(said) && !/(मोड|थीम)/.test(said)) return null;
    if (HI_LIGHT.test(said)) return "light";
    if (HI_DARK.test(said)) return "dark";
    return null;
  }
  if (ABOUT.test(said)) return null;
  const named = MODE.exec(said)?.[1]?.toLowerCase();
  const asking = ASK.test(said);
  const off = OFF.test(said);
  // "dark mode", "turn on the light mode", "turn off dark mode" (which means light)
  if (named) {
    if (!asking && !off && said.split(/\s+/).length > 4) return null;
    const look: Look = named === "dark" || named === "night" ? "dark" : "light";
    return off ? (look === "dark" ? "light" : "dark") : look;
  }
  // "make it dark", "make it light for my page", "go dark"
  if (/\b(make|turn|set|go|switch|change)\b/i.test(said) && /\b(it|this|page|screen|portal|everything|website|site|my)\b|^\W*go (dark|light)\W*$/i.test(said)) {
    if (/\b(dark|night)\b/i.test(said) && !/\blight\b/i.test(said)) return "dark";
    if (/\b(light|bright)\b/i.test(said) && !/\bdark\b/i.test(said)) return "light";
  }
  return null;
}
