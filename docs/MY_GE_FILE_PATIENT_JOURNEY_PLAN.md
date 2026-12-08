# MY GE FILE: discovery, ordering and support

Assessment and plan. Based on reading the portal source and the backend's routes, schema and data layer on branch
`patient-portal-backend`. No database was queried. Nothing here is clinical, legal or regulatory advice.

## 1. What exists today

| Area | Exists | Detail |
|---|---|---|
| Patient sign-in | Yes | Email and password; lockout; forced change of an assigned password; several hospitals per email |
| Patient records, tests, progress, reports, PDF, timeline, consents | Yes, read-only | Session-bound `/portal/me/*` routes |
| Patient account creation | Staff only | `POST /clinic/patients` (Orderer), then `POST /admin/patients/{id}/logins` (Administrator) |
| Hospitals | Internal records | `organisations`: name, address, city, region, country, phone, general email. Listed only to platform operators |
| Signed-in patient's hospital contact | Yes | Name, phone, email from `/portal/me/account` |
| Test catalogue | Staff only | `tests`: name, assembly, CDSCO class, status; `test_genes`. `GET /clinic/tests` needs a staff session |
| Orders | Staff only | Need an Orderer, a consent that staff recorded, and a test of the same hospital |

## 2. What is missing

The hospital directory was on this list; phase 3 built it.

| Requested | Missing in the backend |
|---|---|
| Google, Microsoft sign-in | No OAuth/OIDC integration or account-linking model |
| Self-registration | No route, by design. No account that exists without a hospital |
| Email or phone verification, mobile number | No verification tokens, no email or SMS sender found, no patient phone field |
| Test cards and details | No description, purpose, category, sample type, preparation, turnaround or publish flag |
| Prices | No price, currency or tax fields anywhere |
| Orders by patients | No order request; `ordered_by` must be a staff user |
| Sample collection choice | No model |
| Payment | No gateway, payment record or refund model |
| Appointments | No doctors directory, slots or bookings |
| Support requests | No model (contact details only) |

## 3. Proposed journey

**Today (phase 1):** Welcome → Sign In → existing portal. Get Started opens the hospital list and says the hospital creates the account.

**Target:** Welcome → Get Started → verified account → choose a hospital → its tests → test details → **order
request** → the hospital checks identity, records consent and clinical need → it places the order → existing tracking
(Order → Sample → QC → Analysis → Review → Report).

Three rules this design depends on:

1. **An account is not a medical record.** A self-registered person is linked to a hospital's patient record only after
   that hospital verifies identity. Never by matching email alone.
2. **A patient asks; the hospital orders.** The clinical order, consent and indication stay a staff act. The patient
   sees "request sent" until the hospital confirms.
3. **Choosing another hospital moves nothing.** Records and orders stay with the hospital that holds them.

## 4. Phased plan

| Phase | Delivers | Backend |
|---|---|---|
| 1. Entry (built) | Welcome page, Get Started, Sign In, support entry | None |
| 2. Support for signed-in patients (built) | Support page with the hospital's recorded phone and email, click to call and email; "My tests & orders" over existing tests; booking shown but disabled | None |
| 3. Hospital directory ([built locally](MY_GE_FILE_PHASE_3_HOSPITAL_DIRECTORY.md), not deployed) | List, search, location filter, details. Selection waits for phase 4 | Migration 0028, operator listing routes, separate public read service |
| 4. Catalogue | Categories, cards, details, hospital prices | Published catalogue fields and price list per hospital; staff must be able to enter them |
| 5. Accounts | Registration, verification, then Google and Microsoft | Account model separate from patient records, email/SMS provider, OIDC, abuse controls, hospital linking |
| 6. Order requests | Request, review of details and price, status | Request records, consent capture, staff acceptance, audit |
| 7. Appointments and payment | Booking; payment after acceptance | Booking and payment provider integrations |

Phases 4 to 7 also need someone on the hospital side to enter catalogue data and act on requests. That means staff
screens, which are outside this project's scope and need their own decision.

## Doctor appointments: what the integration needs

The Support page shows a disabled "Book a doctor appointment" button. Enabling it needs, from a chosen booking system
or new backend routes: the hospital's bookable doctors or services; open slots; create, cancel and list routes that take
the patient from the session; a confirmation that comes only from that system; reminders; and audit records. No reason
for the visit or other clinical detail should be collected until privacy review has covered it.

## Decisions needed before backend work

1. May patients register before any hospital knows them, or only by hospital invitation?
2. Is a patient order a request for the hospital to approve (recommended), or something else?
3. Which hospitals agree to be listed, and who maintains their contacts, tests and prices?
4. Which email, SMS, identity and payment providers?
5. Clinical, legal and privacy review of offering genetic tests this way, including consent and minors.

Until a decision and a real route exist, the portal shows no tests, prices, slots or confirmations, and lists only
hospitals that an operator has published.
