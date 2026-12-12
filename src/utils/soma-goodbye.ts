// "Bye", "no thank you", "okay, you can go": the patient is done and SOMA should leave. A longer sentence counts only
// when it ends that way, so a question that happens to contain "close" or "stop" is still answered.
// "see you" only at the end: "can I see you tomorrow?" is a patient asking for an appointment
const PARTING = /\b(good\W?bye|bye|go away|that'?s all|that is all)\b|(?<!\b(can|could|may|to|i) )\bsee (you|ya)( later| soon| soma| now)*$/;
const ONLY = /^((ok|okay|thanks|thank you|please|soma|hey soma) )*(close|stop|exit|dismiss|by)( (soma|so ma|now|please|it))*$/;
const ENDS = /\b(good\W?bye|bye|no thank you|no thanks|you (can|may) (go|leave)( now| soma)?)( soma| now)*$/;
// "good night" as a parting, not "I had a good night"
const NIGHT = /^((ok|okay|thanks|thank you|bye) )*(good ?night|शुभ रात्रि)( soma| ved| ira| bye)*$/;
const HINDI = /अलविदा|बाय|बंद कर|नहीं,? (धन्यवाद|शुक्रिया)|(आप|तुम) जा (सकते|सकती|सकता)/;

export function saysGoodbye(text: string): boolean {
  const words = text.toLowerCase().replace(/[.,!?।;:-]+/g, " ").trim().split(/\s+/);
  const said = words.join(" ");
  // "my reports are not bad" can be heard as "...not, bye": talk about reports or feelings is not a parting
  if (words.length > 3 && /\b(reports?|tests?|results?|appointment|not|bad|worried|scared|sad)\b/.test(said)) return false;
  if (ENDS.test(said)) return true;
  if (words.length > 6) return false;
  return PARTING.test(said) || ONLY.test(said) || NIGHT.test(said) || HINDI.test(said);
}
