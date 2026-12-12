import { describe, expect, it } from "vitest";
import { asksToExplain } from "../../src/utils/soma-explain";
import { intentOf, isScolding } from "../../src/utils/soma-intent";
import { line } from "../../src/utils/soma-words";

describe("someone cross with SOMA", () => {
  it.each(["you are so useless", "stupid bot", "you don't understand anything", "this is not working", "I am so frustrated", "you're really bad", "worst assistant ever", "shut up", "what is wrong with you", "bakwas hai", "तुम बेकार हो"])("is told sorry: %s", (said) => {
    expect(isScolding(said)).toBe(true);
    expect(intentOf(said)).toBe("other");
  });
  it.each(["what is a nonsense mutation", "I feel hopeless", "I don't understand genetics", "is my result bad", "book an appointment", "hello", "my phone is not working"])("is not taken as scolding: %s", (said) => {
    expect(isScolding(said)).toBe(false);
  });
  it("says sorry and offers help", () => { expect(line("sorry", "en", false)).toBe("I'm sorry for the frustration. How can I help you?"); });
  it("admits it did not understand", () => { expect(line("other", "en", false)).toMatch(/didn't understand/); });
});

describe("general questions about genes", () => {
  it.each(["how do genes pass from parents to children?", "how does DNA work"])("are explained: %s", (said) => { expect(asksToExplain(said)).toBe(true); });
  it.each(["how do genes affect my children", "how do mutations change my risk", "how can genes make me sick"])("are not, when about the patient: %s", (said) => { expect(asksToExplain(said)).toBe(false); });
});
