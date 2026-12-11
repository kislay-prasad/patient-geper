import { api } from "./api-client";

export interface PhoneStatus {
  /** The hospital's text-message service is switched on. */
  available: boolean;
  /** The saved number, mostly hidden. */
  saved: string | null;
  /** Where a confirmation code is waiting, mostly hidden. */
  code_sent_to: string | null;
}

export const phone = {
  status: () => api<PhoneStatus>("/portal/phone"),
  start: (number: string) => api<{ code_sent_to: string }>("/portal/phone", { method: "POST", body: { phone: number } }),
  confirm: (code: string) => api("/portal/phone/confirm", { method: "POST", body: { code } }),
  remove: () => api("/portal/phone", { method: "DELETE" }),
};
