# Role / permission matrix

Authority is **the backend**. The UI hides or shows things for convenience only; every action is re-checked by the
server and a 403 is always surfaced honestly. Nothing here is "trusted" by the frontend.

Roles (database CHECK): Orderer, Lab technician, Interpreter, Approver, Administrator, Auditor, System, Legal and Privacy.

| Capability (patch name) | Orderer | Lab | Interpreter | Approver | Admin | Auditor |
|---|---|---|---|---|---|---|
| patient.read | ✔ | | ✔ | ✔ | | |
| patient.register | ✔ | | | | | |
| consent.read / record / withdraw | read ✔ record/withdraw ✔ | | read ✔ | read ✔ | | read ✔ |
| order.read | ✔ | ✔ | ✔ | ✔ | | ✔ |
| order.create / place / cancel | ✔ | | | | | |
| sample.read | ✔ | ✔ | ✔ | ✔ | | ✔ |
| sample.accession, qc.record | | ✔ | | | | |
| genome.read | ✔ | | ✔ | ✔ | | |
| report.read | | | ✔ | ✔ | ✔ | ✔ |
| report.submit / approve / return / release / finalise | | | submit | approve, return, release, finalise | | |
| audit.read | | | | | | ✔ |
| admin.staff / invitations / organisation / retention / patient_logins / test_catalogue | | | | | ✔ | |

Verified live (real backend): Lab technician → 403 on `/clinic/patients` (read and register); Orderer → 403 on
`/admin/users` and on QC; Auditor → 403 on registering; **Administrator → 403 on `/clinic/patients`** (an Administrator
is not a clinical superuser — the dashboard tile shows "Not available to your role", the page explains the 403).

## How the UI learns roles
1. **Patched backend**: `GET /auth/me/access` → `{roles, capabilities, disabled, mfa_enrolled, password_change_required}`.
   Capability names come from `clinical/capabilities.py` in the patch, derived from the same role sets the route
   gates use. `usePermissions().can()` is exact.
2. **Stock backend**: `/auth/me` has no roles. The UI does not guess; it shows every area with the note
   "Role information unavailable: all areas shown; the server still enforces access", and each page/tile handles
   403 itself (per-tile "Not available to your role", page-level explanation).

Step-up: sensitive staff mutations need a TOTP step-up ticket; a failed step-up (`step_up_failed`) is shown as such.
