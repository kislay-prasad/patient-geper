// SOMA, the portal's assistant: a local development service (soma-service/) under /portal/soma/, so the session cookie goes
// with the request and the server works out who is asking. Questions and answers are kept only on the screen.
import { api } from "./api-client";

// the model runs on this computer and can take minutes
export const ANSWER_TIMEOUT_MS = 300_000;

export const soma = {
  status: (signal?: AbortSignal) => api<{ connected: boolean }>("/portal/soma/status", { signal }),
  ask: (question: string, signal?: AbortSignal) =>
    api<{ answer: string }>("/portal/soma/ask", { method: "POST", body: { question }, signal, timeoutMs: ANSWER_TIMEOUT_MS }),
};
