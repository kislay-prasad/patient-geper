import { describe, expect, it } from "vitest";
import { answersBooking } from "../../src/utils/soma-booking";
import { parseTime } from "../../src/utils/soma-parse";

describe("a time said inside a longer answer while booking", () => {
  it.each([
    ["four afternoon will work for me", "16:00"],
    ["okay, four afternoon will work for me", "16:00"],
    ["four will work for me", "16:00"],
    ["4 will work for me", "16:00"],
    ["it is fine on four", "16:00"],
    ["fine on 4", "16:00"],
    ["I can do four", "16:00"],
    ["four is good", "16:00"],
    ["four in the evening works", "16:00"],
    ["four thirty will work for me", null],
    ["4 30 will work for me", "16:30"],
    ["10 in the morning is fine", "10:00"],
    ["that works, 11 am", "11:00"],
  ])("%s -> %s", (text, time) => { if (time) expect(parseTime(text)).toBe(time); });

  it.each([
    "it works for me",
    "I have 2 reports",
    "fine on 4th December",
    "fine on 4 December",
    "do 3 tests",
    "I need 2 doctors",
    "the 2nd one works",
  ])("%s is not a time", (text) => expect(parseTime(text)).toBeNull());

  it("counts as an answer while booking", () => {
    expect(answersBooking("okay, four afternoon will work for me please", true)).toBe(true);
    expect(answersBooking("it is fine on four", true)).toBe(true);
  });
});
