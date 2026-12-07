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
