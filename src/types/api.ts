// Shapes of the GEPER patient API, read from clinical/portal_endpoints.py and auth_endpoints.py.
export interface Patient { patient_id: string; name: string; dob: string; sex: string }

export interface Account {
  email: string;
  password_changed_at: string;
  organisation_name: string;
  organisation_phone: string | null;
  organisation_email: string | null;
}

export interface Stage { stage: string; state: string }

export interface Order {
  order_id: string;
  created_at: string;
  placed_at: string | null;
  cancelled_at: string | null;
  /** Why the hospital cancelled it, in the words it recorded. Null when it recorded none. */
  cancellation_reason?: string | null;
  stages: Stage[];
}

export interface OrderDetail {
  order_id: string;
  test_name: string;
  sample_received_at: string | null;
  quality_checked_at: string | null;
  analysis_completed_at: string | null;
}

/** An order joined with its details. `details` is null when the backend did not send any for it. */
export interface Test extends Order { details: OrderDetail | null }

export interface StandingReport { report_id: string; order_id: string; released_at: string; is_retracted: boolean }
export interface WithdrawnReport { status: "withdrawn"; report_id: string; released_at: string; withdrawn_at: string; notice: string }
export type Report = StandingReport | WithdrawnReport;

/** One released report in the amendment series (GET /portal/me/trends). Report history, NOT clinical measurements. */
export interface ReportVersion {
  report_id: string;
  order_id: string;
  released_at: string;
  amends_report_id: string | null;
  superseded_by_report_id: string | null;
  is_retracted: boolean;
}

export interface Consent { scope: string; recorded_at: string; withdrawn_at: string | null; status: "active" | "withdrawn" | "replaced" }

export interface OrganisationChoice { org_id: string; name: string }

/**
 * `GET /portal/me/reports/{id}/summary`: the sealed plain-language summary of one released report (GEPER option B1).
 * Fixed sentences only, sealed by the Approver: no gene, no variant, no classification. The backend serves it only when
 * the deployment switch is on; every other case is a 404.
 */
export interface ReportSummary {
  report_id: string;
  released_at: string;
  template_version: string;
  /** One per area the test looked at, in the backend's fixed order. */
  items: Array<{ analysis_type: string; title: string; state: string; text: string }>;
  next_steps: string;
  limits: string;
}
