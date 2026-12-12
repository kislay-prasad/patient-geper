import { describe, expect, it } from "vitest";
import { lookAsked } from "../../src/utils/soma-theme";

describe("asking for dark or light mode by speaking or typing", () => {
  it.each([
    ["make it dark mode for my page", "dark"],
    ["make it dark", "dark"],
    ["make it light", "light"],
    ["turn on the dark mode", "dark"],
    ["turn on the light mode", "light"],
    ["dark mode", "dark"],
    ["light mode please", "light"],
    ["switch to dark mode", "dark"],
    ["I want light mode", "light"],
    ["can you make the page dark", "dark"],
    ["turn off the dark mode", "light"],
    ["night mode", "dark"],
    ["go dark", "dark"],
    ["डार्क मोड चालू करो", "dark"],
    ["लाइट मोड लगाओ", "light"],
  ])("%s -> %s", (text, look) => expect(lookAsked(text)).toBe(look));

  it.each([
    "show my reports",
    "my report has a dark spot",
    "what is dark mode",
    "is it a light result",
    "book an appointment",
    "I want to talk about my results",
    "turn on the visual assistant",
    "",
  ])("%s changes nothing", (text) => expect(lookAsked(text)).toBeNull());
});
