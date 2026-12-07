import { api } from "./api-client";
import type {
  ActivityPage, AuditEntry, DirectoryEntry, InvitationIssued, InvitationView, OrganisationProfile, Page, PatientLoginStatus,
  RetentionPolicy, StaffUserProfile, StaffUserSummary,
} from "../types/api";

const id = encodeURIComponent;

export const adminUsers = {
  list: (q: { q?: string; role?: string; disabled?: string; limit?: number; offset?: number }) => api<Page<StaffUserSummary>>("/admin/users", { query: { ...q } }),
  get: (userId: string) => api<StaffUserProfile>(`/admin/users/${id(userId)}`),
  /** Approver / Administrator grants and Administrator revocation need the caller's fresh authenticator code (403 step_up_failed otherwise). */
  grantRole: (userId: string, b: { role: string; basis?: string; totp_code?: string }) => api<{ assignment_id: string }>(`/admin/users/${id(userId)}/roles`, { method: "POST", body: b }),
  revokeRole: (userId: string, role: string, totp_code?: string) =>
    api<{ revoked: number }>(`/admin/users/${id(userId)}/roles/${id(role)}`, { method: "DELETE", ...(totp_code ? { body: { totp_code } } : {}) }),
  setDisabled: (userId: string, disabled: boolean) => api(`/admin/users/${id(userId)}/disabled`, { method: "POST", body: { disabled } }),
  unlock: (userId: string) => api(`/admin/users/${id(userId)}/unlock`, { method: "POST" }),
  /** Preferred reset: the person chooses their own password through an emailed/handed-over activation token. */
  resetInvitation: (userId: string, b: { expires_in_hours?: number; totp_code?: string } = {}) =>
    api<InvitationIssued>(`/admin/users/${id(userId)}/password-reset-invitation`, { method: "POST", body: b }),
};

export const directory = {
  list: (q: { q?: string; state?: string; role?: string; limit?: number; offset?: number }) => api<Page<DirectoryEntry>>("/admin/staff", { query: { ...q } }),
};

export const invitations = {
  list: (q: { status?: string; limit?: number; offset?: number }) => api<Page<InvitationView>>("/admin/invitations", { query: { ...q } }),
  create: (b: { email: string; roles: string[]; approver_basis?: string; expires_in_hours?: number; totp_code?: string }) =>
    api<InvitationIssued>("/admin/invitations", { method: "POST", body: b }),
  revoke: (invId: string) => api(`/admin/invitations/${id(invId)}/revocation`, { method: "POST" }),
  resend: (invId: string, b: { expires_in_hours?: number; totp_code?: string } = {}) => api<InvitationIssued>(`/admin/invitations/${id(invId)}/resend`, { method: "POST", body: b }),
};

export const activity = {
  /** Administrator: allow-listed administration events. Page backwards with `before` = previous `next_before`. */
  list: (q: { limit?: number; before?: number }) => api<ActivityPage>("/admin/activity", { query: { ...q } }),
};

export const audit = {
  /** Auditor only. */
  list: (q: { limit?: number; order?: "asc" | "desc"; after_log_id?: number; since?: string; until?: string; user_id?: string; action?: string }) =>
    api<AuditEntry[]>("/admin/audit", { query: { ...q } }),
};

export const organisation = {
  get: () => api<OrganisationProfile>("/admin/organisation"),
  patch: (b: Record<string, string | undefined>) => api<{ changes: Record<string, unknown>; updated_at: string | null }>("/admin/organisation", { method: "PATCH", body: b }),
  retention: () => api<RetentionPolicy>("/admin/organisation/retention-policy"),
};

export const patientLogins = {
  status: (patientId: string) => api<PatientLoginStatus>(`/admin/patients/${id(patientId)}/login`),
};
