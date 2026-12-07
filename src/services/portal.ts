import { api } from "./api-client";
import type { PortalOrder, PortalPatient, PortalReport, PortalReportEntry, PortalTrendPoint } from "../types/api";

// No function here accepts a patient identifier. The patient is bound by the session.
export const portal = {
  login: (b: { org_id: string; email: string; password: string }) =>
    api("/portal/login", { method: "POST", body: b, expectUnauthorized: true }),
  logout: () => api("/portal/logout", { method: "POST" }),
  me: () => api<PortalPatient>("/portal/me"),
  tests: () => api<PortalOrder[]>("/portal/me/tests"),
  reports: () => api<PortalReportEntry[]>("/portal/me/reports"),
  report: (reportId: string) => api<PortalReport>(`/portal/me/reports/${encodeURIComponent(reportId)}`),
  trends: () => api<PortalTrendPoint[]>("/portal/me/trends"),
  changePassword: (b: { current_password: string; new_password: string }) =>
    api("/portal/password", { method: "POST", body: b, expectUnauthorized: true }),
};
