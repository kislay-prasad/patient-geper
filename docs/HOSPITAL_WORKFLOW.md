# Hospital workflow (as implemented)

Patient → consent → order → placement → sample accession → QC → (analysis/review/report: backend-side) → release.

| Step | Screen | Role (backend) | Notes |
|---|---|---|---|
| Register patient | Patients → Register | Orderer | name, DOB (not future), sex M/F/O/U; demographics are read-only afterwards (no update endpoint) |
| Record / withdraw consent | Patient → Consent | Orderer | history incl. superseded/withdrawn; an order needs an active consent of the right scope |
| Create & place order | Patient → Orders & tests | Orderer | draft → placed; cancel with confirmation; stored state is *not* progress |
| Accession sample | Lab → Incoming orders | Lab technician | blood / saliva / tissue / dna, condition on receipt |
| Record QC | Lab → Sample | Lab technician | `passed` or `failed` (+reason). Re-recording **overwrites** (warned). Failed QC is a red, separate state — never counted as success |
| Failed samples | Lab → Failed QC | Lab, Orderer, … | list only; the platform has no rejection/recollection transitions |
| Reports | Reports (by ID) | Interpreter/Approver/Auditor/Admin | status, sign-off claims, retraction flag; a non-released report shows "Not released" |
| Staff | Staff, Invitations | Administrator | invite, grant/revoke role (step-up), disable, unlock, reset-invitation |
| Organisation | Organisation | Administrator | profile + retention policy |
| Activity / Audit | Activity, Audit | Administrator / Auditor | read-only; audit is Auditor-only |

Dashboard = real totals only (patients, orders, samples, QC passed/failed/pending, recent activity for roles that may
read it). Departments, queues-by-age, approvals pending and turnaround are not shown (no API).
