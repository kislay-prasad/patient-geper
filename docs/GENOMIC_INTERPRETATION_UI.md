# Genomic interpretation UI

**What exists:** Patient → Genomics shows the chromosome-level view the backend serves
(`/clinic/patients/{id}/genome/chromosomes[/{name}]`): where reported small variants lie, **coordinates and alleles
only**. Visible roles: Orderer / Interpreter / Approver (genome.read).

**What does not, and why:** the backend has no HTTP routes for interpretations, evidence, ACMG criteria or variant
classification (BACKEND_GAPS #4). The UI therefore has **no** variant-classification, evidence or VUS-vs-pathogenic
screens — building them would require invented data. The page says so explicitly ("no gene, consequence,
population-frequency or classification evidence").

**Rules the future workspace must follow (when the API exists):** never display evidence the backend did not return;
render VUS visually and textually distinct from pathogenic/likely pathogenic; show the review state
(draft → under_review → approved/returned) and block any "released" appearance for non-released items; keep
classification actions behind the review workflow and role gates; show who/when for every claim.
