import { api } from "./api-client";
import type { Page, SampleView } from "../types/api";

const id = encodeURIComponent;
export const SAMPLE_TYPES = ["blood", "saliva", "tissue", "dna"] as const;
// QC verdicts the backend accepts on write: only these two. "pending" is the initial state and is never writable.
export const QC_VERDICTS = ["passed", "failed"] as const;

export const lab = {
  samples: (q: { order_id?: string; qc_status?: string; limit?: number; offset?: number }, signal?: AbortSignal) => api<Page<SampleView>>("/lab/samples", { query: { ...q }, signal }),
  sample: (sampleId: string) => api<SampleView>(`/lab/samples/${id(sampleId)}`),
  accession: (orderId: string, b: { sample_type: string; condition_on_receipt?: string }) =>
    api<{ sample_id: string }>(`/lab/orders/${id(orderId)}/samples`, { method: "POST", body: b }),
  recordQc: (sampleId: string, b: { qc_status: string; qc_reason?: string }) => api(`/lab/samples/${id(sampleId)}/qc`, { method: "POST", body: b }),
};
