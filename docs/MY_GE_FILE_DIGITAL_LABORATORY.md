# Digital Laboratory interface

Plan and record for the redesign of the patient portal after the approved dashboard mockup. Frontend only: no route, API
call, authentication, permission or backend behaviour changes.

## What is reused

Session handling, `useLoad`, every service, the status and stage rules in `utils/model.ts` and `utils/stages.ts`, the PDF
download, and all existing routes.

## Plan

1. Design system: warm ivory surfaces, charcoal type, electric-blue accent, translucent-looking cards, drawn laboratory
   artwork. System fonts only (the security policy allows no third-party files).
2. Shell: full-height sidebar with the MY GE FILE wordmark and two groups; notifications and profile menu top right; a
   menu button on tablet and phone.
3. Dashboard: greeting, four counts, Active Experiment, SOMA, recent reports, quick-access cards.
4. The same system on every other page.
5. Tests, browser checks at three sizes, notes.

## Where the mockup and the data differ

| Mockup | What is built | Why |
|---|---|---|
| Photographic laboratory scene | dashboard: the supplied Genomic Signature image (`public/lab/genome-hero*.webp`); other page headers carry one illustration each (below) | replaced on request |
| Notification bell | lists notices read from the patient's own records; the dot appears only when there are some | there is no notification service |
| "Est. next update ~ 1 day" | left out | the backend supplies no estimate |
| SOMA "Start a conversation" | connected afterwards, as a local trial | see [SOMA](MY_GE_FILE_SOMA.md) |
| Health Insights: "key findings and personalised insights" | "Measurements over time, when they are available" | the portal receives no findings or measurements |
| Recent reports | current reports only; replaced, retracted and withdrawn ones are never shown as current | |
| "Reports Ready" | counts current reports only (replaced versions are no longer counted) | |
| Not in the mockup | "Needs your attention" and recent activity are kept | existing safety information and function |

## Page header illustrations

`PageHeader` takes `art`; the picture is `public/headers/<art>.webp`, placed by the `.art-<art>` rule in `app.css`.
Eight: tests (also test pages), reports (also report pages), timeline, insights, profile, privacy, settings, support. The
ninth is the dashboard's own image. To replace one, overwrite the file and set its `aspect-ratio` in `app.css`.

They are cut from the supplied nine-panel reference image, about 250 to 320 pixels wide: enough at header size, not for
anything larger. The year labels in the timeline panel were painted out so they cannot be read as the patient's dates.
The pictures are decoration only (no text alternative needed) and show no patient data.

## Checked on 2026-12-08

Local only, synthetic data. Type check and build pass; unit 114, browser 69 (desktop 1440, tablet 820, Pixel 7 emulation,
plus 320px), integration 28 passed and 1 skipped (login rate limit). The browser run includes the automated accessibility
rules and a sideways-scroll check on the screens it captures. The sidebar routes, a test page, a withdrawn report and
the notification and account panels were also opened in the local preview; the only console errors were the expected
refusals (401 before sign-in, 410 for the withdrawn report).

Not checked: Safari, Firefox, real phones, screen readers, and the opened notification and account panels with the
automated accessibility rules.

## Backend dependencies for the rest of the mockup

- SOMA for real patients: clinical and privacy sign-off ([record](MY_GE_FILE_SOMA.md))
- Estimated update times: a reliable estimate from the laboratory workflow
- Notifications with read and unread state: a notification service
- Health Insights: approved measurements or patient-facing findings
