import { api } from "./api-client";

const id = encodeURIComponent;
export const genome = {
  /** Clinician route (Orderer / Interpreter / Approver). Audited server-side as genome_read. Coordinates and alleles only. */
  chromosomes: (patientId: string) => api<{ patient_id: string; analyses: Record<string, unknown>[] }>(`/clinic/patients/${id(patientId)}/genome/chromosomes`),
  chromosome: (patientId: string, name: string) => api<{ patient_id: string; chromosome: string; analyses: Record<string, unknown>[] }>(`/clinic/patients/${id(patientId)}/genome/chromosomes/${id(name)}`),
};
