import { describe, expect, it } from "vitest";
import { afterWake } from "../../src/utils/soma-wake";

describe("Hey Soma", () => {
  it.each(["Hey, Soma.", "hey soma", "Hi, Soma.", "Okay so mom", "Hey, so much.", "हे सोमा", "Soma", "Hey Sooma", "Hey Sona.", "hay summer", "Hey, so ma.", "Hey show ma", "Okay, so, ma'am.", "Hey Suma", "Hai, Shoma!", "Kisoma", "Hi, sir, ma"])("wakes on %s", (said) => expect(afterWake(said)).toBe(""));
  it("keeps what was asked in the same breath", () => {
    expect(afterWake("Hey, Soma. Take me to settings.")).toBe("Take me to settings.");
    expect(afterWake("Okay so mom, how many tests do I have?")).toBe("how many tests do I have?");
  });
  it.each(["I need some help with my mother.", "Take me to settings", "I asked Soma yesterday", "So, what is next?", "somatic variant", "Hey, so what is next?", "okay some of them", "hey there", "so much to do", "hey show me my reports", "okay so how many tests do I have"])("ignores %s", (said) => expect(afterWake(said)).toBeNull());
});
