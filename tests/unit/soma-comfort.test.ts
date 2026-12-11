import { describe, expect, it } from "vitest";
import { comfortLine, betterLine, feelsBetter, helpNumbers, isUnwell, stillTalking, unwellLine, humanHelp, isDistressed, keepGoingLine, safeComfort, selfHarmLine, startLine, talksOfSelfHarm } from "../../src/utils/soma-comfort";
import { intentOf } from "../../src/utils/soma-intent";

describe("who is distressed", () => {
  it.each([
    "I'm so scared about my report", "I am really worried", "I feel so alone", "I'm devastated", "I can't stop crying", "why me", "I don't know what to do",
    "I'm afraid to open my report", "I don't want to see it", "my life is over", "I feel like giving up", "I just need to talk", "I am so upset seeing this", "I don't feel well", "i do not feel well", "I am not feeling well", "I feel sick", "I'm not okay", "मेरी तबीयत ठीक नहीं है", "मुझे ठीक नहीं लग रहा", "meri tabiyat theek nahi hai",
    "मुझे बहुत डर लग रहा है", "मैं बहुत परेशान हूँ", "मैं रो रही हूँ", "मेरे साथ ही क्यों", "मुझे घबराहट हो रही है", "mujhe bahut dar lag raha hai", "main bahut pareshan hoon",
  ])("%s", (q) => expect(isDistressed(q)).toBe(true));

  it.each([
    "show my reports", "don't worry about it", "no worries", "what is a hearing loss panel", "when is my appointment", "book an appointment", "मेरी रिपोर्ट दिखाओ", "thank you",
  ])("not distressed: %s", (q) => expect(isDistressed(q)).toBe(false));
});

describe("talk of ending their life", () => {
  it.each([
    "I want to kill myself", "I want to end my life", "I can't go on", "everyone is better off without me", "no reason to live", "I wish I was dead", "life is pointless", "end it all",
    "मैं मरना चाहता हूँ", "मुझे जीने का मन नहीं", "मैं आत्महत्या करना चाहती हूँ", "main marna chahta hoon",
  ])("%s", (q) => { expect(talksOfSelfHarm(q)).toBe(true); expect(intentOf(q)).toBe("emergency"); });

  it("is not set off by ordinary talk", () => {
    for (const q of ["show my reports", "the test was cancelled", "I'm scared about my report", "मेरी रिपोर्ट दिखाओ"]) expect(talksOfSelfHarm(q)).toBe(false);
  });

  it("the answer is warm, points to help and asks if they are safe, in both languages and voices", () => {
    for (const [lang, female] of [["en", false], ["hi", false], ["hi", true]] as const) {
      // the first thing said is warmth and an invitation to talk, never a list of numbers
      const first = selfHarmLine(1, lang, female);
      expect(first).not.toMatch(/\d/);
      expect(first).toMatch(lang === "en" ? /I'm right here with you, and I'm listening/ : /मैं यहीं आपके साथ हूँ/);
      // the way to help follows
      const help = helpNumbers(lang, false);
      expect(help).toMatch(/112.*14416/);
      expect(help).toMatch(lang === "en" ? /Are you safe/ : /सुरक्षित/);
      expect(helpNumbers(lang, true)).toMatch(/112.*14416|14416.*112/);
    }
    // and then it keeps talking, kindly, without repeating itself
    expect(new Set([2, 3, 4].map((n) => selfHarmLine(n, "en", false))).size).toBe(3);
    expect(selfHarmLine(2, "en", false)).not.toMatch(/\d/);
  });
});

describe("what SOMA says", () => {
  it("never says what a result means, promises it will be fine, or gives a figure", () => {
    const FORBIDDEN = /\d|will be (fine|ok|okay)|don'?t worry|nothing to worry|diagnos|medic|risk|cancer|positive|negative|mutation|chances?/i;
    const all = [startLine("en", false), betterLine("en", false), humanHelp("GEPER Lab", "en"), ...[1, 2, 3, 4, 5, 6].map((n) => keepGoingLine(n, "en", false))];
    for (const s of all) expect(s).not.toMatch(FORBIDDEN);
    for (const s of [startLine("hi", false), ...[1, 2, 3, 4, 5].map((n) => keepGoingLine(n, "hi", true))]) expect(s).not.toMatch(/चिंता मत|सब ठीक हो जाएगा|दवा|इलाज|कैंसर|\d/);
  });
  it("uses a woman's wording for Ira in Hindi", () => {
    expect(keepGoingLine(1, "hi", true)).toContain("सुन रही हूँ");
    expect(keepGoingLine(1, "hi", false)).toContain("सुन रहा हूँ");
  });
  it("names the hospital when it suggests a person, and 'your hospital' when it does not know the name", () => {
    expect(humanHelp("GEPER Lab", "en")).toContain("GEPER Lab can arrange for a doctor or genetic counsellor");
    expect(humanHelp(null, "en")).toContain("your hospital can arrange");
  });
});

describe("what a model may say", () => {
  it("accepts short, kind replies", () => {
    expect(safeComfort("That sounds so heavy. I'm here with you. What feels hardest right now?", "en")).not.toBeNull();
    expect(safeComfort("यह सुनकर बहुत दुख हुआ। मैं आपके साथ हूँ। क्या आप और बताना चाहेंगे?", "hi")).not.toBeNull();
  });
  it.each([
    "Everything will be fine, don't worry.", "It is probably nothing serious.", "Your risk is low.", "This could be cancer, but treatment exists.", "You have a 90 percent chance.",
    "Take some medicine and rest.", "Call me at 0123456789.", "Visit http://example.com for more.", "One. Two. Three. Four. Five.", "",
    "x".repeat(500), "सब ठीक हो जाएगा।", "कोई दवा ले लीजिए।",
  ])("refuses: %s", (reply) => expect(safeComfort(reply, reply.match(/[\u0900-\u097F]/) ? "hi" : "en")).toBeNull());
  it("refuses a reply in the wrong language", () => {
    expect(safeComfort("मैं आपके साथ हूँ।", "en")).toBeNull();
    expect(safeComfort("I am here with you.", "hi")).toBeNull();
  });
  it("tidies markdown away", () => {
    expect(safeComfort("**I'm** here with you.", "en")).toBe("I'm here with you.");
  });
});

describe("feeling better", () => {
  it.each(["I'm okay now", "I feel better", "that helped, thank you", "let's go back to my reports", "that's enough", "अब ठीक हूँ", "अब बेहतर लग रहा है"])("%s", (q) => expect(feelsBetter(q)).toBe(true));
  it.each(["I'm scared", "I'm not okay", "show reports"])("not: %s", (q) => expect(feelsBetter(q)).toBe(false));
});

describe("talking, or asking for something", () => {
  it("is still talking when frightened about a report, or afraid to open it", () => {
    for (const q of ["I am so scared about my report", "I'm afraid to open my report", "I don't want to see it"]) expect(stillTalking(intentOf(q), q)).toBe(true);
  });
  it("asks for something when it says show, open or download", () => {
    for (const q of ["show me my report", "please open my report", "where is my report"]) expect(stillTalking(intentOf(q), q)).toBe(false);
  });
  it("booking and other tasks are never taken as talk", () => {
    expect(stillTalking(intentOf("I'm scared, can I book an appointment"), "I'm scared, can I book an appointment")).toBe(false);
  });
});

describe("'I don't feel well'", () => {
  it.each(["I don't feel well", "I'm not feeling well", "I feel sick", "मेरी तबीयत ठीक नहीं है"])("asks whether it is the body or the heart: %s", (q) => {
    expect(isUnwell(q)).toBe(true);
    expect(isDistressed(q)).toBe(true);
  });
  it("is kind, asks, and says to call 112 if it is the body and serious", () => {
    expect(unwellLine("en", false)).toMatch(/body, or are you feeling low or upset/);
    expect(unwellLine("en", false)).toContain("112");
    expect(unwellLine("hi", true)).toContain("सुन रही हूँ");
  });
});

describe("fixed comfort for what they are going through", () => {
  it.each([
    ["I have depression", /empty and tired|not a burden|too heavy|alone/i],
    ["I am so scared", /frightening|afraid|fear/i],
    ["I am so sad, I keep crying", /low|cry|sadness|honest/i],
    ["why me", /why|hurts|a lot to take in/i],
    ["I am worried about my kids", /love|family|people you love/i],
    ["I am so angry about this", /angry|anger|frustrated/i],
    ["I don't know what to do", /a lot to take in|not to know|overwhelmed/i],
  ])("%s", (q, said) => {
    const line = comfortLine(q, 1, "en");
    expect(line).toMatch(said);
    expect(line).not.toMatch(/will be fine|don't worry|\d/i);
  });
  it("is in Hindi too, never the same line twice in a row, and nothing for what it does not know", () => {
    expect(comfortLine("मुझे बहुत डर लग रहा है", 1, "hi")).toMatch(/[\u0900-\u097F]/);
    expect(comfortLine("I am so scared", 1, "en")).not.toBe(comfortLine("I am so scared", 2, "en"));
    expect(comfortLine("the weather is nice", 1, "en")).toBeNull();
  });
});
