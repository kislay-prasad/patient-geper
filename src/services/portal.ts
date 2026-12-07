import { api, ApiError } from "./api-client";
import type { PortalOrder, PortalPatient, PortalReport, PortalReportEntry, PortalTrendPoint } from "../types/api";

// No function here accepts a patient identifier. The patient is bound by the session.
export const portal = {
  login: (b: { org_id: string; email: string; password: string }) =>
    api("/portal/login", { method: "POST", body: b, expectUnauthorized: true }),
  logout: () => api("/portal/logout", { method: "POST" }),
  me: () => api<PortalPatient>("/portal/me"),
  tests: () => api<PortalOrder[]>("/portal/me/tests"),
  reports: () => api<PortalReportEntry[]>("/portal/me/reports"),
  // The backend answers an unknown / not-yours report id with the generic 401 even on a valid session
  // (verified live). A 401 here must not sign the patient out: re-check the session, and only if that
  // also fails is the session really gone (portal.me() then raises the realm's unauthorized event).
  report: async (reportId: string): Promise<PortalReport> => {
    try {
      return await api<PortalReport>(`/portal/me/reports/${encodeURIComponent(reportId)}`, { expectUnauthorized: true });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await api<PortalPatient>("/portal/me"); // throws + signs out if the session is really invalid
        throw new ApiError(404, "This report is not available.");
      }
      throw e;
    }
  },
  trends: () => api<PortalTrendPoint[]>("/portal/me/trends"),
  changePassword: (b: { current_password: string; new_password: string }) =>
    api("/portal/password", { method: "POST", body: b, expectUnauthorized: true }),
};
