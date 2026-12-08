// Appointments for genetic consultation. A separate, anonymous service (booking-service/): no cookie or credential is sent
// to it and it knows nothing about patient records. Its paths are all under /booking/. Nothing is kept in the browser.
import { ApiError, TIMEOUT_MS } from "./api-client";

export interface OpeningHours { weekday: number; opens: string; closes: string }
export interface Doctor { doctor_id: string; name: string; hours: OpeningHours[] }
// what the hospital has entered; empty and false until it does
export interface Offerings { doctors: Doctor[]; tests: string[]; free_consultation: boolean }
export type Schedule = Offerings & (
  | { bookable: false }
  | { bookable: true; timezone: string; slot_minutes: number; hours: OpeningHours[]; first_date: string; last_date: string });
export interface Match { requested: string; requested_available: boolean; slots: string[] }
export interface Request { listing_id: string; starts_at: string; name: string; phone: string; email?: string; consent: boolean; doctor_id?: string; free_consultation?: boolean }
// sending_to_hospital: a notice is waiting to be sent. It never means the hospital has received or accepted anything.
export interface Booked { reference: string; hospital_name: string; starts_at: string; timezone: string; sending_to_hospital: boolean }

async function call<T>(path: string, init: RequestInit, signal?: AbortSignal): Promise<T> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  const cancel = () => ac.abort();
  signal?.addEventListener("abort", cancel);
  try {
    const res = await fetch(path, { ...init, credentials: "omit", cache: "no-store", signal: ac.signal });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { detail?: unknown } | null;
      throw new ApiError(res.status, typeof body?.detail === "string" ? body.detail : "booking");
    }
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof ApiError || signal?.aborted) throw e;
    throw new ApiError(0, "unreachable");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

export const booking = {
  schedule: (id: string, signal: AbortSignal) => call<Schedule>(`/booking/hospitals/${encodeURIComponent(id)}`, {}, signal),
  match: (id: string, date: string, at: string, doctor?: string) =>
    call<Match>(`/booking/hospitals/${encodeURIComponent(id)}/slots?${new URLSearchParams({ date, at, ...(doctor ? { doctor } : {}) })}`, {}),
  book: (request: Request) =>
    call<Booked>("/booking/appointments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) }),
};
