# Plan: telling a hospital about a new appointment

**Step 1 is built (local files only; no email leaves the computer). Steps 2 to 4 are not.** It extends
[instant appointment](MY_GE_FILE_INSTANT_APPOINTMENT.md). Name and phone in the email was approved for step 1; privacy and
legal review is still needed before real use.

## Where we started

A booking was saved and nobody at the hospital learned of it. No part of the system sends real email or text messages,
and that is still true.

## Recommendation: email to a bookings address each hospital names

Every hospital can receive it with no new software. All the work stays in `booking-service/`: no change to the clinical
backend or to any staff screen.

| Choice | For | Against |
|---|---|---|
| **Email (recommended first)** | works for any hospital; low effort | personal details sit in a mailbox; being sent is not being read |
| Text message | seen quickly | sender registration and cost for each message; little room |
| A bookings screen for hospital staff | details stay in one place | needs staff sign-in, a new interface and training |
| Link to the hospital's calendar system | no double booking | different work for every hospital |

## What the email says

- Subject: `New appointment request: 15 Dec 2026, 09:30 [MGF-XXXX-XXXX]`. No name.
- Body: date, time and time zone, reference code, name, phone, optional email.
- A calendar file with the time and reference only.
- No health information (none is collected).

**Decision for you.** A name beside "genetic consultation" is sensitive. The alternative is an email with only time and
reference, but then the hospital cannot call the person until it has a screen to look them up. I recommend including name
and phone, sent only to a mailbox with limited access that the hospital agrees in writing to use. The consent text on the
booking form must then say the details are emailed to the hospital. Privacy and legal review is needed before real use.

## How it works

1. The booking and a "to send" record are saved in one transaction, so neither exists without the other.
2. A sender picks up unsent records and sends them. A mail failure never loses or blocks a booking.
3. It retries with growing gaps. After the last try the record is marked failed and listed for whoever runs the service,
   who telephones the hospital.
4. A retry can occasionally send twice; the reference code makes that recognisable.
5. Cancelling (by command today) sends a cancellation email the same way.
6. Logs record the reference and the outcome only, never name, phone or address.

The bookings address is set by the operator, not taken from the public directory listing. It becomes active only after the
hospital reads back a code sent to it, so a mistyped address cannot receive patients' details. In production, a hospital
without an active address is not bookable.

The visitor's screen stays honest: "We are sending your request to the hospital. Call to confirm before you travel." It
never says the hospital has received or accepted it.

## Step 1 as built

- `booking/notify.py` writes each message to a `.eml` file in `BOOKING_MAIL_DIR`, only when `BOOKING_ENVIRONMENT` is
  `development`. Elsewhere there is no way to send, so **no hospital is bookable outside development** until step 2.
- The sender runs inside the service, every 5 seconds. Retries after 1 min, 5 min, 30 min, 2 h and 12 h, then FAILED.
  Nobody is alerted: someone must run `outbox` and look.
- Commands: `python -m booking.admin notify LISTING_ID ADDRESS`, `confirm LISTING_ID CODE`, `outbox`, `retry REFERENCE`.
- In the dev stack, bookings and mail files are kept in `<state folder>/booking/` (ignored by Git). The files hold names
  and phone numbers: use synthetic ones only. Synthetic hospitals get invented `example.test` addresses.
- A changed address receives nothing until confirmed; notices still waiting then go to the new one.

## Order of work

| Step | What | Needs from outside |
|---|---|---|
| 1 | Keep bookings across restarts; "to send" records, sender, retries, address set-up commands, screen wording. Test mail is written to local files; nothing leaves the computer | nothing |
| 2 | Real sending: an email provider, your sending domain with SPF, DKIM and DMARC, bounce handling, an alert on failures | provider account, domain, data-processing agreement |
| 3 | Hospital confirms or declines from the email: a single-use link opening a page with a button (opening the link alone does nothing, as mail scanners open links). The visitor is then told | decision on how the visitor is told |
| 4 | Text messages, phone verification, calendar systems | providers, per hospital work |

Until step 3, an email is a notice, not an acknowledgement: calling to confirm stays on the screen.

## Tests for step 1

- Booking succeeds and one record waits even when sending fails
- Retries, then marked failed; nothing sent twice in normal running
- No mail to an address that has not been confirmed
- Nothing personal in logs or the subject line
- Bookings and unsent records survive a restart

## Also needed before real patients

A retention period and a delete command; protected, backed-up storage; a daily limit for each hospital so false bookings
cannot flood its mailbox (phone numbers are not verified); real consultation hours and holidays from each hospital.
