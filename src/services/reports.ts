import { api, apiFile, ApiError } from "./api-client";
import type { Patient, Report, ReportSummary, ReportVersion } from "../types/api";

/**
 * An id that is not the patient's answers 401 even on a good session (so ids cannot be probed): re-check the session before
 * treating it as signed out.
 */
async function ownReport<T>(request: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  try {
    return await request();
  } catch (e) {
    if (e instanceof ApiError && e.isUnauthorized) {
      await api<Patient>("/portal/me", { signal }); // raises the session event if the session really is gone
      throw new ApiError(404, "not_available");
    }
    if (e instanceof ApiError && e.passwordChangeRequired) await api<Patient>("/portal/me", { signal });
    throw e;
  }
}

const reportPath = (reportId: string) => `/portal/me/reports/${encodeURIComponent(reportId)}`;

export const reports = {
  getAll: (signal?: AbortSignal) => api<Report[]>("/portal/me/reports", { signal }),
  getVersions: (signal?: AbortSignal) => api<ReportVersion[]>("/portal/me/trends", { signal }),
  /** One report. A withdrawn one answers 410 with its notice. */
  getById: (reportId: string, signal?: AbortSignal) =>
    ownReport(() => api<Report>(reportPath(reportId), { signal, expectUnauthorized: true }), signal),
  /** The wording of the approved patient report. 404: none has been approved. */
  getSummary: (reportId: string) => ownReport(() => api<ReportSummary>(`/portal/me/reports/${encodeURIComponent(reportId)}/summary`, { expectUnauthorized: true })),
  /** The approved patient report as a PDF. */
  async getDocument(reportId: string): Promise<{ blob: Blob; name: string }> {
    const file = await ownReport(() => apiFile(`${reportPath(reportId)}/document`, { expectUnauthorized: true }));
    return { blob: file.blob, name: file.name ?? "genetic-report.pdf" };
  },
};
