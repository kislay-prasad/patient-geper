import { describe, expect, it } from "vitest";
import { clearYes, yesOrNo } from "../../src/utils/soma-parse";

describe("everyday ways of saying yes and no", () => {
  it.each([
    "yeah use it", "yeah, go for it", "go for it", "let's go with it", "yeah let's go with it", "yeah do it", "yeah it will work", "that works", "that works for me",
    "it will work for me", "yeah that'll do", "of course", "definitely", "why not", "sounds fine", "alright", "all right then", "cool", "great", "nice, go ahead",
    "yes please", "use that one", "use the old one", "use the same number", "keep it", "that's right", "that's fine", "it's fine", "fine by me", "okay with me",
    "let's do it", "lets do it", "go on", "i agree", "for sure", "yeah sure thing", "yep that's good", "yeah that works", "good", "perfect, let's go", "haan chalega", "yahi chalega",
    "haan use karo", "kar lo", "हाँ चलेगा", "चलो ठीक है", "यही इस्तेमाल करो",
  ])("%s is a yes", (text) => expect(yesOrNo(text)).toBe("yes"));

  it.each([
    "yeah use it", "yeah, go for it", "let's go with it", "yeah do it", "yeah it will work", "that works for me", "of course", "definitely", "alright", "yes please", "let's do it",
    "that's fine", "sounds good, go for it", "yeah that works",
  ])("%s is clear enough to book on", (text) => expect(clearYes(text)).toBe(true));

  it.each([
    "no", "nope", "nah", "no thanks", "don't use it", "that doesn't work", "that won't work for me", "I'd rather not", "not that one", "use another number", "no use a different one", "never mind", "नहीं", "नहीं चाहिए",
  ])("%s is a no", (text) => expect(yesOrNo(text)).toBe("no"));

  it.each([
    "good morning", "good evening Soma", "what is my phone number", "is that fine?", "wait a second", "show my reports", "tell me please", "how much does it cost",
  ])("%s is neither", (text) => expect(yesOrNo(text)).toBeNull());

  it.each(["yeah but what does it cost", "it works but I'm not sure", "maybe it will work", "will it work?", "I guess it works but wait"])("%s does not book", (text) => expect(clearYes(text)).toBe(false));
});
