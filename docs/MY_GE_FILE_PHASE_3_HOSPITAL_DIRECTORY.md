# Phase 3 design: hospital directory

**Status: built and tested locally on 2026-12-08; not committed, pushed or deployed.** No real hospital is listed, and no
existing database has had migration 0028 applied. Not clinical, legal or regulatory advice.

**Built as designed below, except:**

- No Docker Compose service, database-login bootstrap or secrets entry for the new service. Deploying it needs those first
- The proxy templates in `deploy/proxy/` forward `GET /directory/*`; the nginx one was run locally, the Caddy one was not
- The yearly re-check of contacts is a rule for people: nothing reminds anyone or hides an old listing

## To run the service

`clinical.directory_app:app`, with `CLINICAL_DIRECTORY_DSN` (role `clinical_directory`, given `LOGIN` and a password by
the database administrator), `CLINICAL_DEPLOYMENT_ENVIRONMENT`, and `CLINICAL_TRUSTED_PROXIES` set to the proxy (without
it every visitor shares one request limit).

## Deployment: decided

**One shared deployment holds several hospitals** (confirmed 2026-12-08), so this backend can serve the directory. Some
existing migration notes speak of "the hospital DBA" running migrations; in a shared deployment that is whoever
administers the shared database, and the wording and runbooks should be checked before any real rollout.

## What a visitor gets

- `Find a hospital`: cards (name, logo if supplied, city, region, country, services), name or city search, location filter
- Hospital details: address, phone, email, website, services, "details last confirmed on <date>", call and email links
- Honest empty states: "No hospitals are listed yet" and "No hospitals match your search"
- Open to anyone, signed in or not. It reads and changes no patient data

**No "select" or "confirm" step yet.** Until there is a catalogue (phase 4) or registration (phase 5), choosing a
hospital would do nothing, so the page offers contact details instead. Phase 4 carries the choice in the page address.

## Principles

1. Not listed by default. Existing and new hospitals stay private until published
2. The listing is its own copy. Editing a hospital's internal profile never changes what the public sees
3. Only listed columns can leave the database. Never the authorised contact, deployment notes, staff or patient data
4. Withdrawal is immediate in the database, and at most 60 seconds in browser or proxy caches
5. No invented content: a missing logo or phone number is left out

## Data: migration `0028_hospital_directory` (with rollback)

New table `directory_listings`, at most one row per hospital:

| Column | Rule |
|---|---|
| `org_id` | Primary key, references `organisations`. Never sent to the public |
| `listing_id` | Random public identifier, unique |
| `display_name` | Required, 2 to 200 characters |
| `address_line1`, `address_line2`, `city`, `region`, `postal_code`, `country` | City and country required to publish |
| `phone`, `email`, `website` | At least phone or email. Website must start with `https://` |
| `services` | Up to 12 short entries, as the hospital words them |
| `logo_png` | Optional, PNG only (signature and size checked), up to 256 KB. No SVG |
| `consent_reference` | Required to publish: where the hospital's agreement is recorded |
| `confirmed_at`, `confirmed_by` | When the contacts were last checked, and by which operator |
| `published_at`, `withdrawn_at`, `updated_at` | `updated_at` guards against two operators overwriting each other |

Row-level security is on. No application role gets direct table access: everything goes through database functions, as
onboarding does today. A listing is shown only when it is published, not withdrawn **and its hospital is `active`**, so
suspending a hospital removes it at once.

**Test data:** a hospital marked `synthetic` in `record_provenance` can be published only in a development deployment,
and its card says "Synthetic test hospital". A real deployment refuses.

## Who publishes

The platform operator, through the existing operator service (API only, no screen):

| Route | Does |
|---|---|
| `GET /platform/organisations/{org_id}/listing` | Read the draft or published listing |
| `PUT /platform/organisations/{org_id}/listing` | Create or edit the draft |
| `PUT /platform/organisations/{org_id}/listing/logo` | Upload or remove the logo |
| `POST /platform/organisations/{org_id}/listing/publication` | Publish, with consent reference |
| `POST /platform/organisations/{org_id}/listing/withdrawal` | Withdraw, with reason |

Each change writes an audit row inside the database function. Editing a published listing takes it back to draft, so
nothing reaches the public without a publish step. Hospital staff cannot edit their own listing: that needs staff
screens, which are out of scope.

## Public read service

**Recommended:** a third small application, `clinical.directory_app`, with its own database role `clinical_directory`.
That role may run the directory functions and nothing else, so a flaw in this anonymous, internet-facing surface reaches
no credential or clinical table. It follows the pattern of the separate operator service.

*Cheaper alternative:* add the routes to the clinical application. One process fewer, but anonymous traffic then shares
the process that holds patient data. Not recommended.

| Route | Returns |
|---|---|
| `GET /directory/hospitals?q=&country=&region=&city=&limit=&offset=` | Cards. `limit` up to 24, `offset` up to 1000, `q` up to 100 characters |
| `GET /directory/hospitals/{listing_id}` | Details. Unknown, draft, withdrawn and suspended all answer the same 404 |
| `GET /directory/hospitals/{listing_id}/logo` | The PNG, with `nosniff` |
| `GET /directory/locations` | Countries, regions and cities that have a listing, for the filter |

- GET only. No cookie is read or set, no visitor location is requested
- `Cache-Control: public, max-age=60`. Patient responses keep `no-store`
- A per-address request limit in the application (per process, so the real limit belongs at the reverse proxy)
- Search wildcards are escaped; query values stay out of logs

## Portal

- Routes `/hospitals` and `/hospitals/:listingId`, same look as the entry pages
- Reached through "Get Started" on Welcome and sign-in, and from Support
- The local development proxy and the deployment proxy send `/directory/*` to the new service
- Nothing is stored in the browser

## Tests

- Database: unpublished, withdrawn and suspended hospitals never appear; `clinical_directory` is refused every other
  table; the clinical roles cannot write listings; migration and rollback on a disposable database
- API: exact response fields; bounds; wildcard and null-byte input; identical 404s; request limit; logo type and size
- Portal: search, filter, empty and error states, accessibility, phone and tablet, no patient API calls

The backend pins its tables, privileges and routes with census tests. Several will need updating, as with migrations
0026 and 0027; each change will be listed for review.

## Order of work

Each step is local, on `patient-portal-backend` or the portal branch, with no push or deployment.

1. Migration, rollback and database tests
2. Operator routes and tests
3. Public service, Compose entry and tests
4. Portal pages, synthetic listings in the development seed, screenshots

## Decisions made

The recommendations below were accepted on 2026-12-08.

| # | Question | Recommendation |
|---|---|---|
| 1 | One shared deployment, or one per hospital? | Decided: one shared |
| 2 | Separate public service? | Yes |
| 3 | Who publishes: one operator, or a second one approving? | One, audited, with a consent reference |
| 4 | How is a hospital's agreement recorded, and how often are contacts re-checked? | Written agreement; yearly check |
| 5 | Logos in this phase? | Yes, optional; or leave out to build less |

## Not covered

Distance or map search, ratings, test catalogue and prices (phase 4), registration (phase 5), a screen for operators or
hospital staff, translation, and any claim that a listed hospital is accredited or verified for clinical quality.
