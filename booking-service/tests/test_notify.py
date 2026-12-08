"""Notices to hospitals. Synthetic data, temporary database and folder; nothing is sent anywhere."""

import datetime as dt
import email
import logging
from email import policy

import pytest
from fastapi.testclient import TestClient

from booking import admin
from booking.app import create_app
from booking.notify import FileTransport, send_due
from booking.store import RETRY_AFTER, Store
from test_booking import LISTING, MONDAY, NOW, body, lookup

ADDRESS = "bookings@clinic.example.test"


class Clock:
    now = NOW

    def __call__(self):
        return self.now


class Down:
    def send(self, message):
        raise ConnectionError(f"cannot reach {message['To']}")


class Inbox(list):
    def send(self, message):
        self.append(message)


@pytest.fixture()
def clock():
    return Clock()


@pytest.fixture()
def path(tmp_path):
    return str(tmp_path / "b.db")


@pytest.fixture()
def store(path, clock):
    made = Store(path, clock=clock)
    made.set_hours(LISTING, "Asia/Kolkata", 30, [(0, "09:30", "12:00")])
    assert made.confirm_address(LISTING, made.set_address(LISTING, ADDRESS))
    return made


def book(store, at="10:30", email_address="person@example.test"):
    return store.book(LISTING, f"{MONDAY}T{at}", "Test Person", "+910000000001", email_address)


def test_the_hospital_is_sent_the_details_but_none_in_the_subject(store, tmp_path):
    reference = book(store)
    assert send_due(store, FileTransport(str(tmp_path / "mail"))) == 1
    [saved] = (tmp_path / "mail").iterdir()
    message = email.message_from_bytes(saved.read_bytes(), policy=policy.default)
    assert message["To"] == ADDRESS and message["Subject"] == f"New appointment request: 4 Jan 2027, 10:30 [{reference}]"
    text = message.get_body(("plain",)).get_content()
    assert all(part in text for part in ("Test Person", "+910000000001", "person@example.test", "Asia/Kolkata", reference))
    [calendar] = list(message.iter_attachments())
    ics = calendar.get_content()
    ics = ics.decode() if isinstance(ics, bytes) else ics
    assert "DTSTART:20270104T050000Z" in ics and "DTEND:20270104T053000Z" in ics
    assert "Test Person" not in ics and "+91" not in ics
    assert send_due(store, Inbox()) == 0  # not sent twice


def test_a_failed_send_keeps_the_booking_retries_then_gives_up(store, clock, caplog):
    caplog.set_level(logging.INFO)
    reference = book(store)
    for wait in RETRY_AFTER:
        assert send_due(store, Down()) == 0
        assert send_due(store, Inbox()) == 0  # not before its time
        clock.now += wait
    send_due(store, Down())
    [notice] = store.notices()
    assert notice["failed_at"] and notice["attempts"] == len(RETRY_AFTER) + 1 and notice["last_error"] == "ConnectionError"
    assert [a["reference"] for a in store.appointments()] == [reference]
    assert "FAILED" in caplog.text and reference in caplog.text
    assert not any(secret in caplog.text for secret in ("Test Person", "+91", ADDRESS, "person@"))
    assert store.retry(reference) == 1 and send_due(store, Inbox()) == 1


def test_a_cancellation_follows_the_booking_and_names_nobody(store, clock):
    reference = book(store)
    assert store.cancel(reference)
    inbox = Inbox()
    send_due(store, Down())
    assert send_due(store, inbox) == 0  # the cancellation does not overtake the booking still waiting
    clock.now += RETRY_AFTER[0]
    send_due(store, inbox)
    send_due(store, inbox)
    assert [m["Subject"].split(":")[0] for m in inbox] == ["New appointment request", "Appointment cancelled"]
    assert "Test Person" not in inbox[1].get_body(("plain",)).get_content()


def test_two_senders_do_not_take_the_same_notice(store):
    book(store)
    assert len(store.claim_due()) == 1 and store.claim_due() == []


def test_nothing_goes_to_an_unconfirmed_address(path, clock):
    made = Store(path, clock=clock)
    made.set_hours(LISTING, "Asia/Kolkata", 30, [(0, "09:30", "12:00")])
    code = made.set_address(LISTING, ADDRESS)
    assert not made.confirm_address(LISTING, "WRONG") and made.address(LISTING) is None
    book(made)
    assert made.notices() == [] and made.confirm_address(LISTING, code.lower())
    # a changed address must be confirmed again; what was waiting does not go to it
    book(made, "11:00")
    made.set_address(LISTING, "other@clinic.example.test")
    inbox = Inbox()
    assert send_due(made, inbox) == 0 and inbox == []


def test_bookings_and_unsent_notices_survive_a_restart(store, path, clock):
    reference = book(store)
    again = Store(path, clock=clock)
    assert [a["reference"] for a in again.appointments()] == [reference] and send_due(again, Inbox()) == 1


def test_the_answer_says_a_notice_is_on_its_way_only_when_it_can_be(store):
    made = TestClient(create_app(store, lookup, "development", mail=True)).post("/booking/appointments", json=body())
    assert made.status_code == 201 and made.json()["sending_to_hospital"] is True
    without = TestClient(create_app(store, lookup, "development")).post("/booking/appointments", json=body(starts_at=f"{MONDAY}T11:00"))
    assert without.json()["sending_to_hospital"] is False


def test_outside_development_a_hospital_that_cannot_be_told_takes_no_bookings(path, clock):
    made = Store(path, clock=clock)
    made.set_hours(LISTING, "Asia/Kolkata", 30, [(0, "09:30", "12:00")])
    real = lambda listing_id: {"name": "Clinic", "synthetic": False}  # noqa: E731
    for mail, confirmed, bookable in [(True, False, False), (False, True, False), (True, True, True)]:
        if confirmed:
            made.confirm_address(LISTING, made.set_address(LISTING, ADDRESS))
        client = TestClient(create_app(made, real, "production", mail=mail))
        assert client.get(f"/booking/hospitals/{LISTING}").json()["bookable"] is bookable
        assert client.post("/booking/appointments", json=body()).status_code == (201 if bookable else 422)


def test_the_operator_sets_and_confirms_an_address(path, tmp_path, monkeypatch, capsys):
    monkeypatch.setenv("BOOKING_DB", path)
    monkeypatch.setenv("BOOKING_MAIL_DIR", str(tmp_path / "mail"))
    monkeypatch.setenv("BOOKING_ENVIRONMENT", "development")
    admin.main(["notify", LISTING, ADDRESS])
    [saved] = (tmp_path / "mail").iterdir()
    text = email.message_from_bytes(saved.read_bytes(), policy=policy.default).get_content()
    code = text.split("set it up: ")[1].split()[0]
    assert code not in capsys.readouterr().out  # the code reaches only the address itself
    with pytest.raises(SystemExit) as done:
        admin.main(["confirm", LISTING, code])
    assert done.value.code == 0 and Store(path).address(LISTING) == ADDRESS
    monkeypatch.setenv("BOOKING_ENVIRONMENT", "production")
    with pytest.raises(SystemExit, match="no way to send mail"):
        admin.main(["notify", LISTING, ADDRESS])
