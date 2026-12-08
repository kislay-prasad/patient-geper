// What a question is asking SOMA to DO. Reports, tests, doctors and booking are answered from the records and services, not by
// the model, so they cannot be made up. Anything not recognised here goes to the model as a plain question.
export type Intent = "emergency" | "meaning" | "free_consultation" | "tests_offered" | "booking" | "reports" | "question";

const RULES: Array<[Intent, RegExp]> = [
  ["emergency", /(hurt|harm|kill)(ing)? myself|suicid|end my life|can'?t breathe|chest pain/],
  ["meaning", /\b(report|result)s?\b.*\b(mean|means|say|says|explain|interpret|normal|abnormal|positive|negative)\b|\b(mean|means|explain|interpret)\b.*\bmy (report|result)s?\b|\bdo i have\b/],
  ["free_consultation", /free (genetic |genomic )?consult/],
  ["tests_offered", /confused|not sure (which|what) test|(which|what) (genetic |genomic )?tests? (should|can|could|do you|do they|are (offered|available))|tests? (offered|you offer|are available)|(list|show|all)( me)?( of| all)?( the)? (available )?tests (offered|available|you)|list( all)?( the)? tests/],
  ["booking", /\bbook(ing)?\b|appointment|consultation|\bdoctors?\b|\bdr\b|\bslots?\b|timings?\b|when (is|are|can) .*(available|free|see)/],
  ["reports", /\breports?\b|download|\bpdf\b|\bmy results?\b/],
];

export function intentOf(question: string): Intent {
  const q = question.toLowerCase();
  return RULES.find(([, pattern]) => pattern.test(q))?.[0] ?? "question";
}

/** The doctor the question names, if it names one of these. "Dr" and "Test" are not names. */
export function namedDoctor<T extends { name: string }>(question: string, doctors: T[]): T | undefined {
  const words = new Set(question.toLowerCase().split(/[^a-z]+/));
  return doctors.find((d) => d.name.toLowerCase().split(/[^a-z]+/).some((w) => w.length > 2 && w !== "test" && words.has(w)));
}

/** True when the question asks for a doctor by name ("Dr Smith"), whether or not we have one. */
export const asksForADoctorByName = (question: string) => /\b(dr\.?|doctor) (?!appointment|available|availability|timing|is|are|can|for|free)[a-z]{3,}/i.test(question);
