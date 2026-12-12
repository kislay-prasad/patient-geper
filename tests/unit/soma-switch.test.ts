import { describe, expect, it } from "vitest";
import { switchTo } from "../../src/utils/soma-switch";

describe("switching between the assistants by speaking", () => {
  it.each([
    ["okay I wanna go with the visual assistant", "visual"],
    ["switch to visual", "visual"],
    ["I want to talk to Ira", "visual"],
    ["turn on the visual assistant", "visual"],
    ["can we switch to the voice assistant", "voice"],
    ["I want to use voice", "voice"],
    ["go back to the voice assistant", "voice"],
    ["switch to the chatbot", "chat"],
    ["I wanna talk to the chat bot", "chat"],
    ["let's go to the chat", "chat"],
    ["I want to type", "chat"],
    ["विज़ुअल असिस्टेंट खोलो", "visual"],
    ["वॉइस असिस्टेंट पर चलो", "voice"],
    ["चैटबॉट पर जाओ", "chat"],
  ])("%s -> %s", (text, way) => expect(switchTo(text)).toBe(way));

  it.each([
    "show my reports",
    "what is the chat for",
    "can I type my question",
    "my voice is tired",
    "I want to book an appointment",
    "is my face report ready",
    "what can you do",
    "",
    "I want to talk about my results",
    "that was a very long and rambling sentence about how I want to go and see the visual results of my face test at the lab today after lunch with my family",
  ])("%s stays as it is", (text) => expect(switchTo(text)).toBeNull());
});
