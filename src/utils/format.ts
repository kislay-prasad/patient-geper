const SEX: Record<string, string> = { M: "Male", F: "Female", O: "Other", U: "Not recorded" };
export const sexLabel = (s: string) => SEX[s] ?? s;

/** A calendar date (YYYY-MM-DD) is never shifted by time zone. */
export function formatDate(iso: string): string {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const d = day ? new Date(Date.UTC(+day[1], +day[2] - 1, +day[3])) : new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", ...(day ? { timeZone: "UTC" } : {}) });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** A short reference a patient can quote. */
export const shortRef = (id: string) => id.replace(/-/g, "").slice(0, 8).toUpperCase();

export const firstName = (full: string) => full.trim().split(/\s+/)[0] ?? "";

/** A number to dial, or null when the recorded text holds more than a number (an extension, two numbers, a note). */
export const dialable = (phone: string) => {
  const digits = phone.replace(/[\s().-]/g, "");
  return /^\+?\d+$/.test(digits) ? digits : null;
};
