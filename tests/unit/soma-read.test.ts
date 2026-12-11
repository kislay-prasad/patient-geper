import { describe, expect, it } from "vitest";
import { asksToReadOut } from "../../src/utils/soma-read";

describe("read it out", () => {
  it.each(["Read it out.", "Can you read it out?", "Please read them to me", "Read that aloud", "Okay, read the list", "Could you read out the names, please?", "Tell me them", "Say it out loud", "Can you eat it out?", "इसे पढ़ो", "पढ़कर सुनाओ"])("reads on %s", (said) => expect(asksToReadOut(said)).toBe(true));
  it.each(["Read my report", "Tell me", "Tell me about my tests", "What tests do you offer?", "Take me to reports", "Say hello to the doctor"])("leaves %s alone", (said) => expect(asksToReadOut(said)).toBe(false));
});
