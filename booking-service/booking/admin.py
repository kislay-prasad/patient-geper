"""
For whoever runs the booking service. There is no staff screen.

    python -m booking.admin list                      every appointment, with names and phone numbers
    python -m booking.admin cancel MGF-XXXX-XXXX      free that time again
    python -m booking.admin hours LISTING_ID Asia/Kolkata 30 mon=09:30-13:00 mon=14:00-17:00 sat=09:30-12:30
    python -m booking.admin doctor LISTING_ID "Dr Name" mon=10:00-13:00   add a doctor or replace their hours
    python -m booking.admin tests LISTING_ID "Test A" "Test B"    the tests this hospital offers (replaces the list)
    python -m booking.admin free-consultation LISTING_ID on|off   whether it offers a free consultation (off unless set)
    python -m booking.admin notify LISTING_ID ADDRESS  set a hospital's bookings address and send it a code
    python -m booking.admin confirm LISTING_ID CODE   activate the address with the code the hospital read back
    python -m booking.admin outbox                    notices waiting or FAILED (tell those hospitals by telephone)
    python -m booking.admin retry MGF-XXXX-XXXX       try a failed notice again
    python -m booking.admin synthetic-hours           DEVELOPMENT ONLY: invented hours, doctors, tests and addresses
"""

import json
import os
import re
import sys
import urllib.request

from booking.notify import FileTransport, verification
from booking.store import Store

DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
# invented, for the two synthetic test hospitals
SYNTHETIC = {
    "GEPER Lab": [(d, "09:30", "13:00") for d in range(6)] + [(d, "14:00", "17:00") for d in range(5)],
    "Hawkins Hospital": [(d, "10:00", "16:00") for d in (1, 3, 5)],
}
# also invented. The test names are the ones the development seed puts in each synthetic hospital's catalogue.
SYNTHETIC_OFFERINGS = {
    "GEPER Lab": {
        "doctors": {"Dr. Test Asha": [(d, "09:30", "13:00") for d in (0, 2, 4)], "Dr. Test Rohan": [(d, "14:00", "17:00") for d in (1, 3)]},
        "tests": ["Hereditary Cancer Panel", "Pharmacogenomic Panel", "Cardiac Gene Panel", "Carrier Screening", "Metabolic Panel", "Hearing Loss Panel"],
        "free_consultation": True,
    },
    "Hawkins Hospital": {"doctors": {}, "tests": ["Southern Panel"], "free_consultation": False},
}


def parse(entry: str) -> tuple[int, str, str]:
    day, span = entry.split("=")
    opens, closes = span.split("-")
    return DAYS.index(day.lower()), opens, closes


def main(argv: list[str]) -> None:
    store = Store(os.environ["BOOKING_DB"])
    if argv[:1] == ["list"]:
        for a in store.appointments():
            print(a["starts_at"], a["reference"], a["name"], a["phone"], a["email"] or "-", "CANCELLED" if a["cancelled_at"] else "")
    elif argv[:1] == ["cancel"] and len(argv) == 2:
        sys.exit(0 if store.cancel(argv[1]) else "no live appointment has that reference")
    elif argv[:1] == ["hours"] and len(argv) >= 5:
        store.set_hours(argv[1], argv[2], int(argv[3]), [parse(e) for e in argv[4:]])
    elif argv[:1] == ["doctor"] and len(argv) >= 4:
        store.set_doctor(argv[1], argv[2], [parse(e) for e in argv[3:]])
    elif argv[:1] == ["tests"] and len(argv) >= 2:
        store.set_tests(argv[1], argv[2:])
    elif argv[:1] == ["free-consultation"] and len(argv) == 3 and argv[2] in ("on", "off"):
        store.set_free_consultation(argv[1], argv[2] == "on")
    elif argv[:1] == ["notify"] and len(argv) == 3:
        folder = os.environ.get("BOOKING_MAIL_DIR")
        if not folder or os.environ.get("BOOKING_ENVIRONMENT") != "development":
            sys.exit("no way to send mail: only the development file transport exists")
        if not re.fullmatch(r"[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+", argv[2]):
            sys.exit("not one email address")
        FileTransport(folder).send(verification(argv[2], store.set_address(argv[1], argv[2])))
        print("code sent; nothing about anyone goes there until it is confirmed")
    elif argv[:1] == ["confirm"] and len(argv) == 3:
        sys.exit(0 if store.confirm_address(argv[1], argv[2]) else "that code does not match")
    elif argv == ["outbox"]:
        for n in store.notices():
            if not n["sent_at"]:
                print(n["reference"], n["kind"], "FAILED" if n["failed_at"] else "waiting", f"tries={n['attempts']}", n["last_error"] or "")
    elif argv[:1] == ["retry"] and len(argv) == 2:
        sys.exit(0 if store.retry(argv[1]) else "nothing unsent has that reference")
    elif argv == ["synthetic-hours"]:
        if os.environ.get("BOOKING_ENVIRONMENT") != "development":
            sys.exit("synthetic hours are for a development set-up only")
        url = os.environ["BOOKING_DIRECTORY_URL"].rstrip("/") + "/directory/hospitals?limit=24"
        with urllib.request.urlopen(url, timeout=10) as answer:  # noqa: S310
            listings = json.load(answer)["items"]
        for listing in listings:
            if listing["synthetic"] and listing["name"] in SYNTHETIC:
                store.set_hours(listing["listing_id"], "Asia/Kolkata", 30, SYNTHETIC[listing["name"]])
                offered = SYNTHETIC_OFFERINGS[listing["name"]]
                for doctor, hours in offered["doctors"].items():
                    store.set_doctor(listing["listing_id"], doctor, hours)
                store.set_tests(listing["listing_id"], offered["tests"])
                store.set_free_consultation(listing["listing_id"], offered["free_consultation"])
                if not store.has_address(listing["listing_id"]):  # an invented address, never reachable
                    slug = listing["name"].lower().replace(" ", "-")
                    store.confirm_address(listing["listing_id"], store.set_address(listing["listing_id"], f"bookings@{slug}.example.test"))
                print("hours set for", listing["name"])
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
