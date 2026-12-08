"""Run: PYTHONPATH=booking-service pytest booking-service/tests   (synthetic data, a temporary database)"""

import datetime as dt
import sqlite3
import threading
import uuid

import pytest
from fastapi.testclient import TestClient

from booking.app import create_app
from booking.store import SlotTaken, Store

LISTING = str(uuid.uuid4())
OTHER = str(uuid.uuid4())
# Monday 2027-01-04, 08:00 in India
NOW = dt.datetime(2027, 1, 4, 2, 30, tzinfo=dt.timezone.utc)
MONDAY = "2027-01-04"


def lookup(listing_id):
    return {"name": "Synthetic Clinic", "synthetic": True} if listing_id in (LISTING, OTHER) else None


@pytest.fixture()
def store(tmp_path):
    made = Store(str(tmp_path / "b.db"), clock=lambda: NOW)
    made.set_hours(LISTING, "Asia/Kolkata", 30, [(0, "09:30", "12:00"), (1, "14:00", "15:00")])
    return made


@pytest.fixture()
def client(store):
    return TestClient(create_app(store, lookup, "development"))


def body(**changes):
    return {"listing_id": LISTING, "starts_at": f"{MONDAY}T10:30", "name": "Test Person", "phone": "+91 00000 00001",
            "consent": True, **changes}


def slots(client, date=MONDAY, at="10:30", listing=LISTING):
    return client.get(f"/booking/hospitals/{listing}/slots", params={"date": date, "at": at})


def test_hours_are_shown_and_a_hospital_without_hours_is_not_bookable(client):
    shown = client.get(f"/booking/hospitals/{LISTING}").json()
    assert shown["bookable"] and shown["timezone"] == "Asia/Kolkata" and shown["first_date"] == MONDAY
    assert client.get(f"/booking/hospitals/{OTHER}").json() == {"bookable": False, "doctors": [], "tests": [], "free_consultation": False}
    assert client.get(f"/booking/hospitals/{uuid.uuid4()}").status_code == 404


def test_the_wanted_time_is_matched_when_free(client):
    found = slots(client).json()
    assert found["requested_available"] is True and f"{MONDAY}T10:30" in found["slots"]


def test_too_soon_or_closed_times_give_the_closest_free_ones(client):
    found = slots(client, at="08:00").json()  # before opening; and 09:30 is inside the two hours' notice
    assert found["requested_available"] is False
    assert f"{MONDAY}T09:30" not in found["slots"] and found["slots"][0] == f"{MONDAY}T10:00"
    # Wednesday has no hours: the next days that do are offered
    later = slots(client, date="2027-01-06").json()
    assert later["slots"] and all(s >= "2027-01-11" for s in later["slots"])


def test_booking_returns_a_reference_and_takes_the_time(client, store):
    made = client.post("/booking/appointments", json=body())
    assert made.status_code == 201 and made.headers["cache-control"] == "no-store"
    answer = made.json()
    assert answer["reference"].startswith("MGF-") and len(answer["reference"]) == 13
    assert set(answer) == {"reference", "hospital_name", "starts_at", "timezone", "sending_to_hospital"}  # no name or phone comes back
    assert answer["sending_to_hospital"] is False  # no confirmed address here
    assert f"{MONDAY}T10:30" not in slots(client).json()["slots"]
    again = client.post("/booking/appointments", json=body(name="Someone Else", phone="+91 00000 00002"))
    assert again.status_code == 409 and again.json() == {"detail": "slot_taken"}
    assert [a["phone"] for a in store.appointments()] == ["+910000000001"]
    assert store.cancel(answer["reference"]) and f"{MONDAY}T10:30" in slots(client).json()["slots"]


def test_two_people_at_once_cannot_take_one_time(store):
    results = []

    def take(n):
        try:
            results.append(store.book(LISTING, f"{MONDAY}T11:00", f"Person {n}", f"+9100000001{n:02}", None))
        except SlotTaken:
            results.append(None)

    threads = [threading.Thread(target=take, args=(n,)) for n in range(8)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert len([r for r in results if r]) == 1 and len(results) == 8


@pytest.mark.parametrize("changes", [
    {"consent": False}, {"name": "A"}, {"phone": "not a phone"}, {"email": "nobody"}, {"starts_at": f"{MONDAY}T10:45"},
    {"starts_at": "2027-01-03T10:30"}, {"starts_at": "2027-06-07T10:30"}, {"starts_at": "2027-02-30T10:30"},
    {"reason": "a health detail"},
])
def test_refusals_store_nothing_and_repeat_nothing(client, store, changes):
    refused = client.post("/booking/appointments", json=body(**changes))
    assert refused.status_code == 422 and "Test Person" not in refused.text
    assert store.appointments() == []


def test_one_phone_cannot_hold_many_times(client):
    for at in ("10:00", "10:30", "11:00"):
        assert client.post("/booking/appointments", json=body(starts_at=f"{MONDAY}T{at}")).status_code == 201
    assert client.post("/booking/appointments", json=body(starts_at=f"{MONDAY}T11:30")).status_code == 429


def test_only_json_is_accepted_and_nothing_can_be_read_back(client):
    assert client.post("/booking/appointments", content="x", headers={"content-type": "text/plain"}).status_code in (415, 422)
    assert client.get("/booking/appointments").status_code == 405


def test_synthetic_hospitals_cannot_be_booked_outside_development(store):
    assert TestClient(create_app(store, lookup, "production")).post("/booking/appointments", json=body()).status_code == 404


def test_directory_down_is_reported_and_nothing_is_booked(store):
    def down(listing_id):
        raise OSError("unreachable")

    assert TestClient(create_app(store, down, "development")).post("/booking/appointments", json=body()).status_code == 503
    assert store.appointments() == []


def test_a_doctor_can_be_booked_only_inside_their_own_and_the_hospitals_hours(client, store):
    doctor = store.set_doctor(LISTING, "Dr. Test", [(0, "11:00", "18:00")])
    shown = client.get(f"/booking/hospitals/{LISTING}").json()
    assert shown["doctors"] == [{"doctor_id": doctor, "name": "Dr. Test", "hours": [{"weekday": 0, "opens": "11:00", "closes": "18:00"}]}]
    found = client.get(f"/booking/hospitals/{LISTING}/slots", params={"date": MONDAY, "at": "10:30", "doctor": doctor}).json()
    assert found["requested_available"] is False and found["slots"][0] == f"{MONDAY}T11:00"
    assert all(s[11:] >= "11:00" and s[11:] < "12:00" for s in found["slots"] if s.startswith(MONDAY))
    outside = client.post("/booking/appointments", json=body(doctor_id=doctor))  # 10:30: the hospital is open, the doctor is not
    assert outside.status_code == 422
    assert client.post("/booking/appointments", json=body(doctor_id=doctor, starts_at=f"{MONDAY}T11:00")).status_code == 201
    assert store.appointments()[0]["doctor_name"] == "Dr. Test"
    assert client.post("/booking/appointments", json=body(starts_at=f"{MONDAY}T11:00")).status_code == 409  # one per time
    assert client.post("/booking/appointments", json=body(doctor_id=str(uuid.uuid4()))).status_code == 422


def test_a_free_consultation_exists_only_where_the_hospital_offers_it(client, store):
    assert client.get(f"/booking/hospitals/{LISTING}").json()["free_consultation"] is False
    assert client.post("/booking/appointments", json=body(free_consultation=True)).status_code == 422
    store.set_free_consultation(LISTING, True)
    store.set_tests(LISTING, ["Panel B", "Panel A"])
    shown = client.get(f"/booking/hospitals/{LISTING}").json()
    assert shown["free_consultation"] is True and shown["tests"] == ["Panel A", "Panel B"]
    assert client.post("/booking/appointments", json=body(free_consultation=True)).status_code == 201
    assert store.appointments()[0]["free_consultation"] == 1


def test_a_database_from_before_doctors_keeps_its_appointments(tmp_path):
    path = str(tmp_path / "old.db")
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE appointments (reference TEXT PRIMARY KEY, listing_id TEXT NOT NULL, starts_at TEXT NOT NULL, "
                   "starts_utc TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT, consented_at TEXT NOT NULL, "
                   "created_at TEXT NOT NULL, cancelled_at TEXT)")
        db.execute("INSERT INTO appointments VALUES ('MGF-OLD', 'l', 's', 'u', 'n', 'p', NULL, 'c', 'c', NULL)")
    db.close()
    kept = Store(path).appointments()
    assert [(a["reference"], a["doctor_name"], a["free_consultation"]) for a in kept] == [("MGF-OLD", None, 0)]
    assert len(Store(path).appointments()) == 1  # opening again changes nothing
