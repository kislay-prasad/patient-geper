import { describe, expect, it } from "vitest";
import { appointmentAnswer, appointmentNotices, asksMyAppointment, upcoming, wallNow } from "../../src/utils/appointments";

const at = (starts_at: string, ref = "R1") => ({ reference: ref, hospital: "GEPER Lab", starts_at, timezone: "Asia/Kolkata" });
const now = new Date("2026-12-12T04:30:00Z"); // 10:00 in India

describe("appointments kept on this device", () => {
  it("reads now on the hospital's clock", () => expect(wallNow("Asia/Kolkata", now)).toBe("2026-12-12T10:00"));
  it("says today, tomorrow and later, soonest first, and drops the past", () => {
    const list = upcoming([at("2026-12-20T09:00", "C"), at("2026-12-13T10:30", "B"), at("2026-12-12T15:00", "A"), at("2026-12-11T10:00", "OLD")], now);
    expect(list.map((c) => [c.item.reference, c.away])).toEqual([["A", 0], ["B", 1], ["C", 8]]);
  });
  it("makes reminders for today and tomorrow", () => {
    const n = appointmentNotices([at("2026-12-13T10:30", "B"), at("2026-12-20T09:00", "C")], now);
    expect(n[0]).toMatchObject({ near: true, title: "Reminder: your appointment is tomorrow at 10:30" });
    expect(n[1]).toMatchObject({ near: false, title: "Your appointment is in 8 days" });
  });
  it("answers when it is, and when there is none", () => {
    expect(appointmentAnswer([at("2026-12-13T10:30")], now, "en")).toContain("You have an appointment tomorrow, on Sunday 13 Dec 2026, 10:30, at GEPER Lab.");
    expect(appointmentAnswer([at("2026-12-13T10:30")], now, "en")).toContain("Sunday");
    expect(appointmentAnswer([], now, "en")).toContain("don't see an upcoming appointment");
    expect(appointmentAnswer([at("2026-12-13T10:30")], now, "hi")).toContain("कल");
  });
  it.each([
    "when is my appointment", "what day is my appointment", "do I have an appointment", "do I have an appointment tomorrow",
    "did I book an appointment", "is my appointment tomorrow", "when is my next appointment", "मेरा अपॉइंटमेंट कब है", "I forgot when we booked the appointment", "I forgot my appointment", "I forgot my date", "I forgot the time", "remind me the date and time", "remind me when my appointment is", "when did we book the appointment", "what time did we book", "मैं अपॉइंटमेंट का समय भूल गया",
  ])("%s asks about it", (t) => expect(asksMyAppointment(t)).toBe(true));
  it.each(["book an appointment", "I want to book an appointment for tomorrow", "cancel my appointment", "show my reports", "when are my reports ready", "remind me to book an appointment", "I forgot my date of birth", "I forgot my sign-in code", "forget it, book an appointment", ""])("%s does not", (t) => expect(asksMyAppointment(t)).toBe(false));
});
