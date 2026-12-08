// Wording shared by the appointment page and SOMA, so a time and a refusal read the same in both.
import { ApiError } from "../services/api-client";
import type { OpeningHours } from "../services/booking";
import { formatDate } from "./format";

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const slotText = (slot: string) => {
  const [date, time] = slot.split("T");
  const day = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  return `${day} ${formatDate(date)}, ${time}`;
};

export const zoneName = (timezone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: timezone, timeZoneName: "long" }).formatToParts().find((p) => p.type === "timeZoneName")?.value ?? timezone;

/** One line for each weekday that has hours. */
export const hoursByDay = (hours: OpeningHours[]) =>
  WEEKDAYS.flatMap((name, day) => {
    const open = hours.filter((h) => h.weekday === day);
    return open.length ? [{ day: name, text: open.map((h) => `${h.opens} to ${h.closes}`).join(", ") }] : [];
  });

export function bookingProblem(error: unknown): string {
  const detail = error instanceof ApiError ? error.detail : "";
  if (detail === "slot_taken") return "Someone has just taken that time. Please choose another.";
  if (detail === "slot_not_offered") return "That time is no longer offered. Please check availability again.";
  if (detail === "too_many_bookings") return "This phone number already has the most upcoming appointments allowed. Contact the hospital.";
  if (detail === "too_many_requests") return "Too many tries. Please wait a few minutes.";
  if (detail === "invalid") return "Check the date, your name, your phone number and email.";
  return "The booking service cannot be reached. Nothing has been confirmed. Please try again.";
}
