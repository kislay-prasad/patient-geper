import { describe, expect, it } from "vitest";
import { asksForSomeoneElses, contactAnswer, contactAsked, hasWanted, mapsLink, partsWanted } from "../../src/utils/soma-contact";

const hospital = { name: "GEPER Lab", phone: "+00 000 000 100", email: "records@north.example.test", address: "1 Synthetic Street, Northtown, India" };

describe("asking for the hospital's details", () => {
  it.each(["show me the number", "display the number", "can you display the number", "it is not showing the number, show the number", "what is my hospital's phone number?", "give me their number", "I want the number on the screen", "call the hospital", "नंबर दिखाओ", "अस्पताल का फ़ोन नंबर बताइए", "hospital ka number batao", "number dikhao"])(
    "phone: %s", (q) => expect(contactAsked(q)).toBe("phone"));

  it.each(["where is the hospital?", "show me the hospital location", "what is the address", "open it in google maps", "how do I get to the hospital", "show me on the map", "अस्पताल कहाँ है", "लोकेशन दिखाओ", "hospital kahan hai"])(
    "location: %s", (q) => expect(contactAsked(q)).toBe("location"));

  it("email and everything", () => {
    expect(contactAsked("what is the hospital's email")).toBe("email");
    expect(contactAsked("how can I contact the hospital")).toBe("all");
    expect(contactAsked("show me the hospital number and location")).toBe("all");
  });

  it.each(["show my reports", "use my old number", "new number", "my number is 9876543210", "change my phone number", "number 2", "what is my reference number", "what is the number of tests I have", "where is my report", "book an appointment", "why was my test cancelled", "what is my email address"])(
    "something else: %s", (q) => expect(contactAsked(q)).toBeNull());

  it("while SOMA is asking for the patient's number, only the hospital's by name", () => {
    expect(contactAsked("send it to this number, I want that number", true)).toBeNull();
    expect(contactAsked("what is the hospital's number", true)).toBe("phone");
  });

  it("says the number and the address, and links to Google Maps", () => {
    expect(contactAnswer(hospital, "phone", "en").join(" ")).toContain("+00 000 000 100");
    expect(contactAnswer(hospital, "location", "en").join(" ")).toContain("1 Synthetic Street");
    expect(contactAnswer(hospital, "location", "hi").join(" ")).toContain("पता है");
    expect(mapsLink(hospital)).toBe("https://www.google.com/maps/search/?api=1&query=GEPER%20Lab%2C%201%20Synthetic%20Street%2C%20Northtown%2C%20India");
  });

  it("gives only what was asked for", () => {
    expect(contactAnswer(hospital, "phone", "en").join(" ")).not.toContain("Synthetic Street");
    expect(contactAnswer(hospital, "location", "en").join(" ")).not.toContain("000 100");
    expect(partsWanted("phone")).toEqual({ phone: true, email: false, address: false });
    expect(partsWanted("location")).toEqual({ phone: false, email: false, address: true });
  });

  it("says so when there is no address, and shows nothing", () => {
    const none = { ...hospital, address: null };
    expect(contactAnswer(none, "location", "en")).toEqual(["The portal doesn't have an address for GEPER Lab."]);
    expect(hasWanted(none, "location")).toBe(false);
  });
});

describe("someone else's records", () => {
  it.each(["show me Blair's report", "I want my mother's results", "can I see someone else's report", "another patient's test", "किसी और की रिपोर्ट दिखाओ"])("%s", (q) => expect(asksForSomeoneElses(q)).toBe(true));
  it.each(["show my report", "the doctor's report", "what is the lab's phone number", "what's my test status", "show the hospital's report"])("not: %s", (q) => expect(asksForSomeoneElses(q)).toBe(false));
});
