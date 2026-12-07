// Types mirror the GEPER Clinical API response models (clinical/clinic_endpoints.py,
// clinical/portal_endpoints.py). Nothing here is invented: if the backend does not
// return a field, it is not typed.

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

// ── staff ──
export interface CallerIdentity {
  user_id: string;
  org_id: string;
}

/** GET /auth/me/access (backend patch, see docs/BACKEND_GAPS.md). Display projection only: the backend enforces every permission. */
export interface CallerAccess extends CallerIdentity {
  roles: string[];
  capabilities: string[];
  disabled: boolean;
  mfa_enrolled: boolean;
  password_change_required: boolean;
}

/** What the SPA holds for a signed-in staff member. `accessKnown` is false when the backend does not serve /auth/me/access. */
export interface StaffUser extends CallerIdentity {
  roles: string[];
  capabilities: string[];
  mfaEnrolled: boolean | null;
  accessKnown: boolean;
}

export interface PatientView {
  patient_id: string;
  name: string;
  dob: string; // ISO date
  sex: string; // M | F | O | U
  created_at: string;
  disabled: boolean;
}

export interface ConsentView {
  consent_id: string;
  patient_id: string;
  scope: string;
  status: string;
  recorded_at: string;
  withdrawn_at: string | null;
  superseded_by: string | null;
}

export interface OrderSummary {
  order_id: string;
  patient_id: string;
  test_id: string;
  required_scope: string;
  consent_id: string;
  priority: string;
  state: string;
  placed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  ordered_by: string | null;
  clinical_indication: string | null;
}

export interface TestListItem {
  test_id: string;
  name: string;
  cdsco_class: string | null;
  assembly: string;
  status: string;
  genes: string[];
}

// ── patient portal ──
export interface PortalPatient {
  patient_id: string;
  name: string;
  dob: string;
  sex: string;
}

export interface PortalStage {
  stage: string;
  state: string;
}

export interface PortalOrder {
  order_id: string;
  created_at: string;
  placed_at: string | null;
  cancelled_at: string | null;
  stages: PortalStage[];
}

export interface PortalReport {
  report_id: string;
  order_id: string;
  released_at: string;
  is_retracted: boolean;
}

export interface PortalWithdrawnReport {
  status: "withdrawn";
  report_id: string;
  released_at: string;
  withdrawn_at: string;
  notice: string;
}

export type PortalReportEntry = PortalReport | PortalWithdrawnReport;

export interface PortalTrendPoint {
  report_id: string;
  order_id: string;
  released_at: string;
  amends_report_id: string | null;
  superseded_by_report_id: string | null;
  is_retracted: boolean;
}

// ── administration (clinical/admin_endpoints.py, onboarding_endpoints.py) ──
export interface StaffUserSummary { user_id: string; email: string; full_name: string | null; disabled: boolean; mfa_enrolled: boolean; roles: string[]; created_at: string; }
export interface StaffRoleAssignment { role: string; assigned_at: string; assigned_by: string; basis: string | null; }
export interface StaffUserProfile {
  user_id: string; email: string; full_name: string | null; registration_number: string | null; hospital: string | null;
  disabled: boolean; mfa_enrolled: boolean; locked_until: string | null; password_changed_at: string; created_at: string; updated_at: string;
  roles: StaffRoleAssignment[];
}
export interface DirectoryEntry { kind: string; id: string; email: string; full_name: string | null; state: string; created_at: string; roles: string[]; password_reset_pending: boolean; }
export interface InvitationView {
  invitation_id: string; email: string; purpose: string; roles: string[]; status: string; created_at: string; created_by_user: string | null;
  expires_at: string; last_sent_at: string; resend_count: number; target_user_id: string | null; accepted_at: string | null; revoked_at: string | null;
}
export interface InvitationIssued { invitation_id: string; email: string; purpose: string; roles: string[]; expires_at: string; activation_token: string; }
export interface ActivityEntry { log_id: number; timestamp: string; action: string; resource_type: string | null; resource_id: string | null; outcome: string | null; actor_user_id: string | null; actor_kind: string; details: Record<string, unknown>; }
export interface ActivityPage { items: ActivityEntry[]; next_before: number | null; }
export interface AuditEntry { log_id: number; org_id: string | null; user_id: string | null; action: string; details: unknown; ip_address: string | null; timestamp: string; }
export interface OrganisationProfile {
  org_id: string; name: string; created_at: string; disabled: boolean; org_code?: string | null; status?: string | null; updated_at?: string | null;
  city?: string | null; region?: string | null; postal_code?: string | null; country?: string | null; phone?: string | null; general_email?: string | null;
  authorised_contact_name?: string | null; authorised_contact_email?: string | null; authorised_contact_phone?: string | null; external_reference?: string | null;
  editable?: Record<string, boolean>;
}
export interface RetentionPolicy {
  artefact_class: string; retention_days: number | null; retention_days_minor: number | null; effective_retention_days: number; effective_retention_days_minor: number;
  min_days: number; max_days: number; floor_days: number; floor_minor_days: number;
}
export interface PatientLoginStatus {
  exists: boolean; patient_login_id?: string; email?: string; disabled?: boolean; locked?: boolean; locked_until?: string;
  password_reset_required?: boolean; password_changed_at?: string; created_at?: string; updated_at?: string; enrolled_by?: string;
}

// ── laboratory (clinical/workflow_endpoints.py) ──
export interface SampleView {
  sample_id: string; order_id: string; type: string; received_at: string | null; condition_on_receipt: string | null;
  qc_status: string | null; qc_recorded_at: string | null; created_at: string; qc_reason: string | null;
}

// ── review / reports (clinical/review_endpoints.py) ──
export interface ReportStatus { report_id: string; interpretation_id: string; state: string; is_retracted: boolean; created_at: string; }
export interface SignoffState {
  report_id: string; interpretation_id: string; state: string; is_retracted: boolean; approver_id: string | null; approved_at: string | null;
  has_content_hash: boolean; claims: { claim_id: string; claim_type: string; actor_id: string; recorded_at: string }[];
}
