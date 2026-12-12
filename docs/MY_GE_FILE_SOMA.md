# SOMA in the patient portal (local development only)

**Changed 2026-12-11:** the card no longer uses an AI model. It greets as Ved, explains a fixed list of genetics words with
a warning (`src/utils/soma-words.ts`, not yet approved by a clinician), refuses medical advice, and sends everything else
to the hospital or a clinical expert. `soma-service/` is no longer called by the portal. Where the text below mentions the
model, it describes the earlier trial.

**Face and voice (2026-12-11):** an animated character, Ved or Ira, says each answer. It loads only when a patient starts a
conversation, from this site's own files (`vendor/`, `public/soma/`), and needs no change to the content security policy.
Every sentence is recorded once with `python scripts/record-soma-voice.py` into `public/soma/voice/`, which git ignores
because the voices are real people's. A deployment must therefore make or copy the recordings before `npm run build`;
without them SOMA is silent and still works. Get written permission from the people whose voices are used.

**Two ways in:** the card offers "Chatbot" (writing only, with a "Speak" button) and "Virtual assistant", which fills the
screen: the patient chooses Ved or Ira, is asked for the microphone, and then just talks. If listening cannot work, a text
box is shown instead.

**Microphone:** it is used only where `GET /portal/soma/status` answers `{"listening": true}`.
`POST /portal/soma/listen` takes `{"audio": <base64 16 kHz WAV>}` and returns `{"text": ...}`. No such service is built for
deployment yet. The proxy templates now allow the microphone for this site only (`microphone=(self)`). A patient's voice is
health data: it needs consent wording and a privacy review before real use.

Recorded 2026-12-08. SOMA is the dashboard card. It is a trial: the model has had no clinical validation, and its service
refuses to start outside development.

The card shows the supplied SOMA BY GEPER logo (`public/brand/soma-by-geper.jpg`, unchanged file). SOMA's own words still
say "your hospital" and name no company.

## What it does, and where each answer comes from

| Asked | Answered by | Model used |
|---|---|---|
| "Where is my report?" | the patient's current reports with a download button; each download is checked by the patient API | no |
| "What does my report mean?" | a fixed refusal, and the report list | no |
| "Which tests can I take?", "I am confused" | the tests the patient's hospital entered; free consultation only if that hospital offers it | no |
| "Book an appointment", "When is Dr X available?" | the hospital's doctors and free times; booked only on "Confirm booking" | no |
| words about self-harm, chest pain, breathing | a fixed message to call the emergency number | no |
| anything else | `soma-1` in Ollama, given the patient's test names, stages and report statuses | yes |

Questions are matched by simple wording rules (`src/utils/soma-intent.ts`). An unusual wording reaches the model, which is
told to point to the buttons. English only. Nothing is remembered between questions.

## The model service (`soma-service/`)

Not the SOMA research agent: no tools, files, database or memory. It sits under `/portal/soma/` so the session cookie
reaches it, forwards that cookie to the patient API to learn who is asking, accepts no patient id, and stores and logs no
question or answer. It therefore receives the session cookie: treat it as part of the authenticated system.

Run: `bash scripts/dev-backend/stack.sh soma` (same `GEPER_DEV_*` variables as the stack), and start the portal with
`GEPER_SOMA_URL`. Needs Ollama with `soma-1:latest`.

## What a hospital enters (`booking-service/`)

`python -m booking.admin doctor | tests | free-consultation` (see the module). Nothing is offered until entered. The
development entries (doctors "Dr. Test ...", tests, free consultation) are invented.

## Limits

- The model can embellish: asked about a failed sample it added that nothing would proceed "until the issue is resolved",
  which no record says. Asked what the quality check is, it added that a new sample would be requested and that a
  failure "does not indicate any health issue": neither is from any approved source. Written rules reduce this but do not
  prevent it; approved fixed wording for such questions would.
- The test list is typed into the booking service; it is not read from the clinical test catalogue, which patients cannot
  reach. Doing that needs a new patient endpoint in the backend.
- The patient's hospital is matched to its directory listing by an exactly equal, unique name. A real link is needed.
- One appointment per hospital and time, even with two doctors free.
- A doctor's holidays and one-off absences cannot be entered.
- Patients cannot view, change or cancel a booking; hospital notices are still written to local files only.

## Before real patients

Clinical safety and privacy review of the model, patient consent for AI processing, validation of its answers, a hosted
model with capacity for several users, monitoring, and a legal view on whether it is a regulated medical product.
