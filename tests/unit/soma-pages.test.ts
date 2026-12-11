import { describe, expect, it } from "vitest";
import { pageAsked } from "../../src/utils/soma-pages";

describe("being taken to a page", () => {
  it.each([
    ["Take me to settings", "/portal/settings"],
    ["I want to change my settings", "/portal/settings"],
    ["settings", "/portal/settings"],
    ["open my privacy settings", "/portal/privacy"],
    ["can you show me my profile", "/portal/profile"],
    ["go to the reports page", "/portal/reports"],
    ["open my tests", "/portal/tests"],
    ["go back home", "/portal/dashboard"],
    ["सेटिंग खोलो", "/portal/settings"],
    ["मुझे प्रोफ़ाइल पर जाना है", "/portal/profile"],
  ])("%s", (said, to) => expect(pageAsked(said)?.to).toBe(to));

  // these are questions SOMA answers where it is
  it.each(["Show my reports", "Where is my report?", "What does my report say?", "Which tests can I take?", "Book an appointment", "I want a home sample collection", "मेरी रिपोर्ट दिखाओ"])(
    "stays put for: %s", (said) => expect(pageAsked(said)).toBeNull());
});

describe("the laboratory page", () => {
  it.each(["take me to the laboratory session", "go to the lab", "open laboratory section"])("%s", (said) => expect(pageAsked(said)?.name).toBe("Laboratory"));
});
