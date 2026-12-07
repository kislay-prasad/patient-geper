import { api, ApiError } from "./api-client";
import type { CallerAccess, CallerIdentity, StaffUser, ConsentView, OrderSummary, Page, PatientView, TestListItem } from "../types/api";

/**
 * Identity + roles. Prefers GET /auth/me/access (roles, capabilities, account state). If the backend does not serve it (404), falls
 * back to GET /auth/me and marks the roles as unknown; the UI then shows everything and relies on the backend's 403s.
 */
export async function loadStaffUser(): Promise<StaffUser> {
  try {
    const a = await api<CallerAccess>("/auth/me/access");
    if (a.password_change_required) throw new ApiError(403, "password_change_required");
    return { user_id: a.user_id, org_id: a.org_id, roles: a.roles, capabilities: a.capabilities, mfaEnrolled: a.mfa_enrolled, accessKnown: true };
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 405)) {
      const me = await api<CallerIdentity>("/auth/me");
      return { ...me, roles: [], capabilities: [], mfaEnrolled: null, accessKnown: false };
    }
    throw e;
  }
}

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

export const orderActions = {
  create: (b: { patient_id: string; test_id: string; consent_id: string; required_scope: string; priority?: string; clinical_indication?: string }) =>
    api<{ order_id: string }>("/clinic/orders", { method: "POST", body: b }),
  place: (orderId: string) => api(`/clinic/orders/${encodeURIComponent(orderId)}/placement`, { method: "POST" }),
  cancel: (orderId: string) => api(`/clinic/orders/${encodeURIComponent(orderId)}/cancellation`, { method: "POST" }),
  get: (orderId: string) => api<OrderSummary>(`/clinic/orders/${encodeURIComponent(orderId)}`),
};

export const activation = {
  inspect: (token: string) => api<{ org_name: string; email: string; purpose: string; roles: string[]; expires_at: string }>("/auth/activate/inspect", { method: "POST", body: { token }, expectUnauthorized: true }),
  begin: (b: { token: string; password: string; full_name?: string }) =>
    api<{ secret: string; provisioning_uri: string; backup_codes: string[]; ticket: string; email: string; org_name: string; purpose: string }>("/auth/activate/begin", { method: "POST", body: b, expectUnauthorized: true }),
  complete: (b: { token: string; password: string; full_name?: string; ticket: string; totp_code: string }) => api("/auth/activate/complete", { method: "POST", body: b, expectUnauthorized: true }),
  resetPassword: (b: { token: string; new_password: string }) => api("/auth/password-reset/complete", { method: "POST", body: b, expectUnauthorized: true }),
};
