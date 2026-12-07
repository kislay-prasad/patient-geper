# Frontend architecture

Vite + React 18 + TypeScript + React Router v6; hand-written CSS (`src/styles.css`, no gradients); no UI framework.
Served under base **`/app/`** because the API owns `/portal/*` and the patient cookie is scoped to `Path=/portal`.

```
src/
  services/    api-client.ts  one fetch wrapper; ApiError; realm-scoped 401 events; GET-only single retry
               sessions.tsx   Staff and Patient session providers (separate, scoped per route area)
               staff.ts admin.ts lab.ts review.ts genome.ts portal.ts   typed calls — only real endpoints
  permissions.tsx             usePermissions / Can / RequireCapability / Forbidden
  components/  ui.tsx hooks.ts (useLoad, useSubmit) StageTracker.tsx layouts.tsx
  pages/       Login, Activate, ChangePassword, hospital/*, portal/*
  __tests__/   unit/component tests (jsdom, fetch stubbed — NOT integration tests)
tests/integration/   real-backend Node tests (no mocks)
tests/e2e/browser.mjs   Chromium → Vite → real backend
scripts/dev-backend/    reproducible local backend (throwaway credentials)
```

## Principles
* **Two realms, never mixed.** Browser attaches the cookie by path; the client never reads, stores or copies a
  credential. `realmOf(path)` decides which session a 401 invalidates; the providers are mounted per area so staff
  and patient screens never probe each other's endpoints. Portal calls take **no patient identifier**.
* **Backend authoritative.** Roles/capabilities come from the server (`/auth/me/access` when available); the UI only
  hides. 403 is always displayed, never swallowed; 401 → session-expiry flow (login redirect), except login calls
  and the portal-report quirk (see BACKEND_API_MAPPING).
* **No invented data.** Every figure is a real endpoint value; absent APIs show an explicit notice (BACKEND_GAPS.md).
* **Safe mutations.** `useSubmit` blocks double submission; POSTs are never retried; destructive actions use
  `ConfirmDialog`; one-time secrets are shown once (`OneTimeSecret`) and never persisted or logged.
* **Loading.** `useLoad` aborts on unmount/dep change and ignores stale responses; it exposes `errorObj` so callers
  can treat 403 per component.
* **Accessibility.** Labelled fields, `role=alert` errors, `aria-busy` tiles, keyboard-reachable tabs/dialogs, no
  colour-only status (badges carry text), responsive layout (sidebar collapses under 800px).

## Deployment shape
Same-origin: one reverse proxy serves `/app/*` (static `dist/`) and forwards `/auth /clinic /admin /portal /lab /review
/exceptions` (+ `/healthz /readyz` if wanted) to the API **preserving Host**. Cross-origin is possible only by adding
the UI origin to `CLINICAL_ALLOWED_ORIGINS`, but `SameSite=Strict` cookies then still require same *site*.
