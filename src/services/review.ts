import { api } from "./api-client";
import type { ReportStatus, SignoffState } from "../types/api";

const id = encodeURIComponent;
export const FINAL_KINDS = [
  { kind: "results-json", label: "Results (JSON)" },
  { kind: "full-pdf", label: "Full report (PDF)" },
  { kind: "short-pdf", label: "Short report (PDF)" },
] as const;

// There is no list-reports endpoint in the backend: every call is by report id.
export const review = {
  status: (reportId: string) => api<ReportStatus>(`/review/reports/${id(reportId)}`),
  revision: (reportId: string) => api<{ report_id: string; revision: Record<string, unknown> }>(`/review/reports/${id(reportId)}/revision`),
  signoff: (reportId: string) => api<SignoffState>(`/review/reports/${id(reportId)}/signoff-state`),
  history: (reportId: string) => api<Record<string, unknown>>(`/review/reports/${id(reportId)}/review-history`),
  disagreements: (reportId: string) => api<unknown>(`/review/reports/${id(reportId)}/disagreements`),
  finalRecord: (reportId: string) => api<Record<string, unknown>>(`/review/reports/${id(reportId)}/final-report-record`),
  artifactUrl: (reportId: string, kind: string) => `/review/reports/${id(reportId)}/final-report/${id(kind)}`,
  submit: (reportId: string) => api(`/review/reports/${id(reportId)}/submission`, { method: "POST" }),
  approve: (reportId: string, document_sha256: string) => api(`/review/reports/${id(reportId)}/approval`, { method: "POST", body: { document_sha256 } }),
  returnReport: (reportId: string, b: { reason: string; required_corrections: string }) => api(`/review/reports/${id(reportId)}/return`, { method: "POST", body: b }),
  release: (reportId: string) => api<{ release_id: string }>(`/review/reports/${id(reportId)}/release`, { method: "POST" }),
  retractions: () => api<unknown>("/review/retraction-reviews"),
};
export type { SignoffState };
