import { api } from "./api-client";
import type { Account, Patient } from "../types/api";

// No function in any service takes a patient identifier: the session names the patient.
export const patient = {
  getProfile: (signal?: AbortSignal) => api<Patient>("/portal/me", { signal }),
  getAccount: (signal?: AbortSignal) => api<Account>("/portal/me/account", { signal }),
};
