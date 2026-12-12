// "Read it out", "can you read them to me?": the patient wants to hear what SOMA has just put up. Only a request about
// "it" or "the list" counts; "read my report" names something, and is answered as its own question.
const THAT = "(it|them|that|those|these|this|all|all of (it|them|these|those)|the (list|names?|details?|options))";
const WORD = `(${THAT}|out|aloud|loud|loudly|to me|for me|me|please|now|again|once|soma)`;
// "reed", "red" and "eat" are how "read" is sometimes heard
const ENGLISH = new RegExp(`^((ok|okay|yes|please|hey|soma|so|and|can you|could you|will you|would you|just) )*(read|reed|red|eat|say|speak|tell)( ${WORD})+$`);
const HINDI = /^((इसे|इन्हें|यह|ये|वो|ज़रा|जरा|सब|कृपया) )*(पढ़|पढ़कर|सुना|बोल)[^ ]*( (दो|दीजिए|दें|सुनाओ|सुनाइए|ना|मुझे))*$/;

export function asksToReadOut(text: string): boolean {
  const said = text.toLowerCase().replace(/[.,!?।;:-]+/g, " ").trim().split(/\s+/).join(" ");
  // "tell me" alone, or "say please", is not about anything on the screen
  if (HINDI.test(said)) return true;
  return ENGLISH.test(said) && new RegExp(`\\b(${THAT}|out|aloud|loud|loudly)\\b`).test(said);
}
