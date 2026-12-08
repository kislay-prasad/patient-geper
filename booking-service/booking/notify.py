"""
Telling a hospital about its appointments by email.

The only transport today writes each message to a file, for development. NOTHING LEAVES THE COMPUTER. Real sending
(a provider, a sending domain) is not built.

Logs carry the reference code and the outcome, never a name, a phone number or an address.
"""

import datetime as dt
import logging
import os
import threading
import uuid
from email.message import EmailMessage
from zoneinfo import ZoneInfo

from booking.store import FORMAT, Store

log = logging.getLogger("booking.notify")
SENDER = "appointments@booking.invalid"  # a real sending domain does not exist yet
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


class FileTransport:
    def __init__(self, folder: str):
        self.folder = folder
        os.makedirs(folder, exist_ok=True)

    def send(self, message: EmailMessage) -> None:
        name = f"{dt.datetime.now(dt.timezone.utc):%Y%m%dT%H%M%S}-{uuid.uuid4().hex[:8]}.eml"
        part = os.path.join(self.folder, name + ".part")
        with open(part, "wb") as handle:
            handle.write(bytes(message))
        os.replace(part, os.path.join(self.folder, name))  # never a half-written message


def _message(to: str, subject: str, body: str) -> EmailMessage:
    message = EmailMessage()
    message["From"], message["To"], message["Subject"] = SENDER, to, subject
    message.set_content(body)
    return message


def verification(to: str, code: str) -> EmailMessage:
    return _message(to, "Confirm this address for appointment notices",
                    "This address was entered to receive appointment notices for your hospital.\n"
                    f"If that is right, give this code to whoever set it up: {code}\n"
                    "If not, ignore this message: nothing will be sent here.\n")


def _calendar(row: dict) -> bytes:
    """Time and reference only: no name or phone number."""
    start = dt.datetime.strptime(row["starts_at"], FORMAT).replace(tzinfo=ZoneInfo(row["timezone"])).astimezone(dt.timezone.utc)
    end = start + dt.timedelta(minutes=row["slot_minutes"])
    stamp = "%Y%m%dT%H%M%SZ"
    cancelled = row["kind"] == "cancelled"
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//booking//EN", f"METHOD:{'CANCEL' if cancelled else 'PUBLISH'}",
             "BEGIN:VEVENT", f"UID:{row['reference']}@booking.invalid", f"DTSTAMP:{start.strftime(stamp)}",
             f"DTSTART:{start.strftime(stamp)}", f"DTEND:{end.strftime(stamp)}", f"SUMMARY:Appointment {row['reference']}",
             f"STATUS:{'CANCELLED' if cancelled else 'CONFIRMED'}", "END:VEVENT", "END:VCALENDAR", ""]
    return "\r\n".join(lines).encode()


def notice(row: dict) -> EmailMessage:
    at = dt.datetime.strptime(row["starts_at"], FORMAT)
    when = f"{at.day} {MONTHS[at.month - 1]} {at.year}, {at:%H:%M}"
    cancelled = row["kind"] == "cancelled"
    heading = "Appointment cancelled" if cancelled else "New appointment request"
    lines = [heading, "", f"When: {when} ({row['timezone']})", f"Reference: {row['reference']}"]
    if row.get("doctor_name"):
        lines.append(f"With: {row['doctor_name']}")
    if row.get("free_consultation"):
        lines.append("Asked for: free consultation about which test to take")
    if not cancelled:
        lines += [f"Name: {row['name']}", f"Phone: {row['phone']}"]
        if row["email"]:
            lines.append(f"Email: {row['email']}")
        lines += ["", "The phone number has not been verified. Use these details only to arrange this appointment."]
    message = _message(row["address"], f"{heading}: {when} [{row['reference']}]", "\n".join(lines) + "\n")
    message.add_attachment(_calendar(row), maintype="text", subtype="calendar", filename=f"{row['reference']}.ics")
    return message


def send_due(store: Store, transport) -> int:
    """Send what is waiting. A failure is retried later; after the last try it is marked failed. Returns how many went."""
    sent = 0
    for row in store.claim_due():
        try:
            if not row["address"]:
                raise LookupError("no confirmed address")
            transport.send(notice(row))
        except Exception as exc:  # noqa: BLE001  whatever went wrong, the booking stays and the notice is tried again
            failed = store.not_sent(row["id"], type(exc).__name__)
            log.warning("%s %s notice %s (%s)", row["reference"], row["kind"], "FAILED, tell the hospital" if failed else "not sent, will retry", type(exc).__name__)
        else:
            store.sent(row["id"])
            sent += 1
            log.info("%s %s notice sent", row["reference"], row["kind"])
    return sent


def run_forever(store: Store, transport, every_seconds: float = 5) -> None:
    def loop():
        pause = threading.Event()
        while True:
            try:
                send_due(store, transport)
            except Exception as exc:  # noqa: BLE001  the sender must not stop
                log.error("sender: %s", type(exc).__name__)
            pause.wait(every_seconds)

    threading.Thread(target=loop, name="notices", daemon=True).start()
