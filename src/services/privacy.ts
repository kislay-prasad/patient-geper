import { api } from "./api-client";
import type { Consent } from "../types/api";

// Read only: the backend records consent through staff and has no patient writer.
export const privacy = {
  getConsents: (signal?: AbortSignal) => api<Consent[]>("/portal/me/consents", { signal }),
};
