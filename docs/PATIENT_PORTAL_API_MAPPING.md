# Patient portal — API mapping

All calls are in `src/services/portal.ts`. None takes a patient identifier. `realmOf()` classifies every `/portal/*` path as the patient realm, so a 401 ends only the patient session.

| UI | Calls | Fields used | Derived in UI (no extra data) |
|---|---|---|---|
| Login | `POST /portal/login` | — | clear error text; lockout/session-cap hint |
| Dashboard | `GET /portal/me`, `/me/tests`, `/me/reports`, `/me/trends` | all | totals, in progress / completed / attention / cancelled counts, reports available, activity (created_at, cancelled_at, released_at, withdrawn_at), record alerts, per-test "n of 6 steps" |
| Profile | `GET /portal/me` | name, dob, sex | age (from dob), sex label |
| My tests | `GET /portal/me/tests`, `/me/reports` | stages, dates, order_id | status (precedence: cancelled > QC failed > report released > preparing > in progress), progress count, filters |
| Test detail | same two + `/me/trends` | — | the single test is selected from the list; reports for the test matched by `order_id` |
| My reports | `GET /portal/me/reports`, `/me/trends` | report items / withdrawn items | status: withdrawn, retracted, superseded, amended, released |
| Report detail | `GET /portal/me/reports/{id}` (+ `/me/trends`) | 4 fields; 410 notice | version history by following amendment edges both ways |
| History | `/me/tests`, `/me/reports`, `/me/trends` | dates | markers: one per real timestamp |
| Settings | `POST /portal/password` | — | confirmation, client-side mismatch check |
| Sign out | `POST /portal/logout` | — | local state cleared either way |
| Privacy | none | — | static, honest unavailable states |

Error mapping: 401 → session-expiry flow (login with "session expired") **except** login, password change, and report detail (re-checks `/portal/me`
first; see backend gap 10); 410 → withdrawn notice; 429 → "Too many attempts"; other → retry banner. Only GETs are retried (once); POSTs never.

Identifier policy: lists show a short reference (first 8 hex, upper-case). The full id appears only after "Show full reference". Routes `/portal/tests/:orderId` and
`/portal/reports/:reportId` validate the UUID format client-side; an id not present in the patient's own list is "not found" without any request.
