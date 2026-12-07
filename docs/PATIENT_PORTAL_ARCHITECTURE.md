# Patient portal — architecture

```
src/pages/portal/
  model.ts       pure view model (status, progress, version chains, activity, alerts, history points) — unit-tested, no React
  parts.tsx      ProgressBar, Ref (short/full reference), SectionCard, Unavailable, StatusBadge, BackLink
  Dashboard.tsx  Tests.tsx (list + detail)  Reports.tsx (list + detail)  History.tsx (SVG timeline)  Account.tsx (profile, privacy, settings)
  Portal.tsx     barrel (keeps App.tsx imports stable)
  portal.css     portal-only styles (selectors prefixed .pp-/.p-shell; no gradients; hospital UI unaffected)
src/components/StageTracker.tsx   six-stage timeline (portal-only; alerts for QC failure / cancelled)
src/utils/stages.ts               stage vocabulary + plain-language text per (stage,state)
src/services/portal.ts            the 8 patient endpoints; sessions.tsx: Patient provider (separate from Staff)
src/components/layouts.tsx        PatientGate / PatientLayout (portal part only)
```
Principles: (1) the backend is the only source of data — every number is a count of returned rows; (2) unknown states are shown verbatim, never
mapped to success; (3) failed QC / cancelled / withdrawn / retracted are visually and textually distinct and never green; (4) absent APIs are
explicit "not available" states; (5) separate realm: provider mounted per area, no staff endpoint is imported by portal code;
(6) responsive by CSS only: stats grid 4→2 columns, two-column dashboard → one below 1024px, tracker horizontal → vertical below 768px, nav scrolls horizontally inside its own box;
(7) accessibility: skip link, landmark nav, `aria-current`, labelled progressbars (`aria-valuenow`), chart has an accessible name, **keyboard-focusable markers** and an equivalent data table, `role=alert` only for real alerts, 44px touch targets, reduced-motion respected.

The hospital UI is not modified: `git diff` for this work touches no file under `src/pages/hospital`, staff services, or staff login; the only shared-file edits
are `App.tsx` (portal routes), `layouts.tsx` (portal layout nav) and the patient section of `Login.tsx` (one message).
