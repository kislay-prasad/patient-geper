# Report governance UI

Report states (backend): `draft`, `under_review`, `approved`, `released`, `returned`; plus an `is_retracted` flag.

Implemented (`Reports.tsx`, `review.ts`): open a report **by ID** (there is no list/queue endpoint); show state,
interpretation id, created time, sign-off claims (claim type, actor, time) and retraction. Non-released reports carry
a visible "Not released" warning; retracted reports a danger notice ("separate from consent withdrawal"). Actions
(submit, approve, return, release) are offered only where the user's capability allows and confirm before sending;
approval requires the `document_sha256` of the reviewed document from the signer's tooling and the UI never
computes or fakes it. Release and final-report artefacts require the S3 store, which the dev backend lacks, so those
paths are **not** verified live and are labelled ◐ in BACKEND_API_MAPPING.

Not implemented (no API): approval queue, report preview/evidence review, amendment history list, audit-trail per
report (the organisation Audit page is the only audit view, Auditor-only). A draft is never rendered as released;
the patient portal receives only what the backend lists as released.
