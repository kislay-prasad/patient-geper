import { api } from "./api-client";
import type { CallerIdentity, ConsentView, OrderSummary, Page, PatientView, TestListItem } from "../types/api";

export const staffAuth = {
  me: () => api<CallerIdentity>("/auth/me"),
  /** Staff login. `org_id` is optional: the backend resolves the organisation from the account. */
  login: (b: { email: string; password: string; totp_code?: string; org_id?: string }) =>
    api("/auth/login", { method: "POST", body: b, expectUnauthorized: true }),
  logout: () => api("/auth/logout", { method: "POST" }),
  changePassword: (b: { current_password: string; new_password: string }) =>
    api("/auth/password", { method: "POST", body: b, expectUnauthorized: true }),
};

export interface PatientQuery {
  q?: string; sex?: string; disabled?: string; limit?: number; offset?: number;
}

export const patients = {
  list: (q: PatientQuery, signal?: AbortSignal) => api<Page<PatientView>>("/clinic/patients", { query: { ...q }, signal }),
  get: (id: string) => api<PatientView>(`/clinic/patients/${encodeURIComponent(id)}`),
  // No org_id, patient_id or actor: the backend derives them from the session.
  register: (b: { name: string; dob: string; sex: string }) =>
    api<{ patient_id: string }>("/clinic/patients", { method: "POST", body: b }),
};

export const consents = {
  list: (patientId: string, limit = 200, offset = 0) =>
    api<Page<ConsentView>>(`/clinic/patients/${encodeURIComponent(patientId)}/consents`, { query: { limit, offset } }),
  record: (patientId: string, b: { scope: string; supersedes_id?: string }) =>
    api<{ consent_id: string }>(`/clinic/patients/${encodeURIComponent(patientId)}/consents`, { method: "POST", body: b }),
  withdraw: (consentId: string) =>
    api(`/clinic/consents/${encodeURIComponent(consentId)}/withdrawal`, { method: "POST" }),
};

export const orders = {
  list: (q: { patient_id?: string; state?: string; test_id?: string; priority?: string; limit?: number; offset?: number }) =>
    api<Page<OrderSummary>>("/clinic/orders", { query: { ...q } }),
  tests: () => api<TestListItem[]>("/clinic/tests"),
};

export const adminPatientAccess = {
  /** Issues a portal login. The password is chosen by the Administrator and never echoed back. */
  createLogin: (patientId: string, b: { email: string; password: string }) =>
    api<{ patient_login_id: string }>(`/admin/patients/${encodeURIComponent(patientId)}/logins`, { method: "POST", body: b }),
  setDisabled: (loginId: string, disabled: boolean) =>
    api(`/admin/patient-logins/${encodeURIComponent(loginId)}/disabled`, { method: "POST", body: { disabled } }),
  resetPassword: (loginId: string, password: string) =>
    api(`/admin/patient-logins/${encodeURIComponent(loginId)}/password`, { method: "POST", body: { password } }),
  unlock: (loginId: string) =>
    api(`/admin/patient-logins/${encodeURIComponent(loginId)}/unlock`, { method: "POST" }),
};
