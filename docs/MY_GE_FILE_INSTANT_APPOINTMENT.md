# Instant appointment for genetic consultation

Built and tested locally with synthetic hospitals and invented consultation hours. **Not deployed. Not ready for real
patients**: see [Limits](#limits).

## What a visitor sees

1. The hospital page offers **Book instant appointment** in place of the former Website button. A hospital with no
   recorded hours, or an unreachable booking service, shows no button and says booking is not available.
2. The consultation hours, in the hospital's own time zone.
3. A preferred date and time. If free it is selected; otherwise the closest free times are offered.
4. Name, phone, optional email and a consent box. No health information is asked.
5. A reference code (`MGF-XXXX-XXXX`), shown only after the service confirms the booking.

No sign-in is needed. Booking creates no patient account and is not linked to any patient record.

## The booking service (`booking-service/`)

Separate from the clinical backend: FastAPI with SQLite. It sends and reads no cookie and has no connection to the
clinical database. Which hospitals exist is asked of the public directory.

| Route | Purpose |
|---|---|
| `GET /booking/hospitals/{listing_id}` | whether it takes bookings, and its hours |
| `GET /booking/hospitals/{listing_id}/slots?date=&at=` | whether that time is free, and the closest free times |
| `POST /booking/appointments` | book; returns the reference code |
| `GET /readyz` | health |

Rules: at least 2 hours' notice, up to 60 days ahead, one live booking for each hospital time (enforced by the database),
at most 3 upcoming bookings for one phone number. No route reads a name, phone or email back. They are passed to the hospital's
confirmed bookings address; the consent box says so. Refusals do not repeat what
was sent.

Settings: `BOOKING_DB`, `BOOKING_MAIL_DIR`, `BOOKING_DIRECTORY_URL`, `BOOKING_ENVIRONMENT` (synthetic hospitals are bookable only when it is
`development`). The portal's dev server forwards `/booking` to `GEPER_BOOKING_URL` (default `http://localhost:8965`).

## Running it

`scripts/dev-backend/stack.sh up` starts it on the API port + 200 and sets invented hours for the synthetic hospitals.
`stack.sh booking` restarts only this service.

There is no staff screen. Whoever runs the service uses, inside its container:

```bash
python -m booking.admin list
python -m booking.admin cancel MGF-XXXX-XXXX
python -m booking.admin hours LISTING_ID Asia/Kolkata 30 mon=09:30-13:00 sat=09:30-12:30
```

## Tests

27 service tests (`booking-service/tests`, needs `fastapi`, `pytest` and `httpx`), unit tests for the screens, and one
browser scenario at three sizes. Run the service tests with `PYTHONPATH=booking-service pytest booking-service/tests`.

## Limits

- **No real hospital is told.** Notices are only written to local files ([notices](MY_GE_FILE_BOOKING_NOTIFICATIONS.md)).
  The screen asks the visitor to call to confirm. Without a link to the hospital's own calendar, a time shown here may
  already be taken there.
- Hospital hours are entered by command. No real hospital's hours are recorded. No holidays or closures.
- The phone number and email are not verified, so someone can book with another person's details or hold many times with
  many numbers. The request limit is per process; a deployment needs one at the proxy.
- No confirmation by text or email. A visitor cannot look up, change or cancel a booking online.
- Development bookings are kept in a local folder, without backups.
- Names and phone numbers are stored without application-level encryption, with no retention period and no delete
  command (cancel keeps the record).
- Proxy configuration, production storage, backups, monitoring and a deployment image are not set up.
- Privacy notice, consent wording and legal review are not done. No regulatory compliance is claimed.

The signed-in Support page's "Book a doctor appointment" button is unchanged and still disabled.
