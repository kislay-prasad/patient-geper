import { api, ApiError } from "./api-client";
import type { Patient, Report, ReportVersion } from "../types/api";

export const reports = {
  getAll: (signal?: AbortSignal) => api<Report[]>("/portal/me/reports", { signal }),
  getVersions: (signal?: AbortSignal) => api<ReportVersion[]>("/portal/me/trends", { signal }),
  /**
   * One report. A withdrawn one answers 410 with its notice. An id that is not the patient's answers 401 even on a good
   * session (so ids cannot be probed): re-check the session before treating it as signed out.
   */
  async getById(reportId: string, signal?: AbortSignal): Promise<Report> {
    try {
      return await api<Report>(`/portal/me/reports/${encodeURIComponent(reportId)}`, { signal, expectUnauthorized: true });
    } catch (e) {
      if (e instanceof ApiError && e.isUnauthorized) {
        await api<Patient>("/portal/me", { signal }); // raises the session event if the session really is gone
        throw new ApiError(404, "not_available");
      }
      if (e instanceof ApiError && e.passwordChangeRequired) await api<Patient>("/portal/me", { signal });
      throw e;
    }
  },
};
