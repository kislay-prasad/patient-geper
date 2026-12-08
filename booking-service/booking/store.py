"""
The booking database: when each hospital sees people, and who has taken which time.

Times are the hospital's own wall-clock times ("2026-12-10T10:30"), with the hospital's time zone kept beside them.
One live appointment per hospital and time is enforced by the database itself, so two people cannot take the same one.

A notice for the hospital (outbox) is written in the same transaction as the booking or cancellation it reports, only
when the hospital has a confirmed address.
"""

import datetime as dt
import hashlib
import secrets
import sqlite3
import uuid
from contextlib import contextmanager
from zoneinfo import ZoneInfo

LEAD = dt.timedelta(hours=2)  # no appointment sooner than this
HORIZON_DAYS = 60
SUGGESTIONS = 6
MAX_UPCOMING_PER_PHONE = 3
# no 0, 1, I, L, O or U: the code is read out and written down
ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ"
FORMAT = "%Y-%m-%dT%H:%M"
# waits after each failed try; the try after the last wait is the final one
RETRY_AFTER = [dt.timedelta(minutes=1), dt.timedelta(minutes=5), dt.timedelta(minutes=30), dt.timedelta(hours=2), dt.timedelta(hours=12)]
LEASE = dt.timedelta(minutes=5)  # a claimed notice is not taken by anyone else for this long

SCHEMA = """
CREATE TABLE IF NOT EXISTS hospitals (
    listing_id TEXT PRIMARY KEY, timezone TEXT NOT NULL, slot_minutes INTEGER NOT NULL CHECK (slot_minutes BETWEEN 10 AND 240));
CREATE TABLE IF NOT EXISTS hours (
    listing_id TEXT NOT NULL REFERENCES hospitals(listing_id), weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
    opens TEXT NOT NULL, closes TEXT NOT NULL CHECK (closes > opens), PRIMARY KEY (listing_id, weekday, opens));
CREATE TABLE IF NOT EXISTS appointments (
    reference TEXT PRIMARY KEY, listing_id TEXT NOT NULL, starts_at TEXT NOT NULL, starts_utc TEXT NOT NULL,
    name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT, consented_at TEXT NOT NULL, created_at TEXT NOT NULL,
    cancelled_at TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS one_live_appointment_per_time ON appointments (listing_id, starts_at) WHERE cancelled_at IS NULL;
CREATE TABLE IF NOT EXISTS notify (
    listing_id TEXT PRIMARY KEY, address TEXT NOT NULL, code_hash TEXT, confirmed_at TEXT);
CREATE TABLE IF NOT EXISTS outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT, reference TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('booked', 'cancelled')),
    timezone TEXT NOT NULL, slot_minutes INTEGER NOT NULL, created_at TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
    next_try_at TEXT NOT NULL, sent_at TEXT, failed_at TEXT, last_error TEXT);
-- what a hospital has chosen to offer; nothing here until it is entered for that hospital
CREATE TABLE IF NOT EXISTS doctors (
    doctor_id TEXT PRIMARY KEY, listing_id TEXT NOT NULL, name TEXT NOT NULL, UNIQUE (listing_id, name));
CREATE TABLE IF NOT EXISTS doctor_hours (
    doctor_id TEXT NOT NULL REFERENCES doctors(doctor_id), weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
    opens TEXT NOT NULL, closes TEXT NOT NULL CHECK (closes > opens), PRIMARY KEY (doctor_id, weekday, opens));
CREATE TABLE IF NOT EXISTS tests (listing_id TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY (listing_id, name));
CREATE TABLE IF NOT EXISTS options (listing_id TEXT PRIMARY KEY, free_consultation INTEGER NOT NULL CHECK (free_consultation IN (0, 1)));
"""


class SlotTaken(Exception):
    pass


class SlotNotOffered(Exception):
    pass


class TooManyBookings(Exception):
    pass


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


class Store:
    def __init__(self, path: str, clock=utcnow):
        self.path, self.clock = path, clock
        with self._open() as db:
            db.executescript(SCHEMA)
            # added after the first bookings were taken: existing rows are kept
            have = {r["name"] for r in db.execute("PRAGMA table_info(appointments)")}
            for column in ("doctor_name TEXT", "free_consultation INTEGER NOT NULL DEFAULT 0"):
                if column.split()[0] not in have:
                    db.execute(f"ALTER TABLE appointments ADD COLUMN {column}")

    @contextmanager
    def _open(self):
        db = sqlite3.connect(self.path, timeout=10, isolation_level=None)  # transactions are explicit
        db.row_factory = sqlite3.Row
        try:
            yield db
        finally:
            db.close()

    # ── hours ──
    def set_hours(self, listing_id: str, timezone: str, slot_minutes: int, hours: list[tuple[int, str, str]]) -> None:
        ZoneInfo(timezone)  # refuse a zone that does not exist
        for _, opens, closes in hours:
            dt.time.fromisoformat(opens), dt.time.fromisoformat(closes)
        with self._open() as db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("DELETE FROM hours WHERE listing_id = ?", (listing_id,))
            db.execute("DELETE FROM hospitals WHERE listing_id = ?", (listing_id,))
            db.execute("INSERT INTO hospitals VALUES (?,?,?)", (listing_id, timezone, slot_minutes))
            db.executemany("INSERT INTO hours VALUES (?,?,?,?)", [(listing_id, *h) for h in hours])
            db.execute("COMMIT")

    def schedule(self, listing_id: str) -> dict | None:
        with self._open() as db:
            hospital = db.execute("SELECT timezone, slot_minutes FROM hospitals WHERE listing_id = ?", (listing_id,)).fetchone()
            rows = db.execute("SELECT weekday, opens, closes FROM hours WHERE listing_id = ? ORDER BY weekday, opens", (listing_id,)).fetchall()
        if hospital is None or not rows:
            return None
        return {"timezone": hospital["timezone"], "slot_minutes": hospital["slot_minutes"], "hours": [dict(r) for r in rows]}

    def window(self, schedule: dict) -> tuple[dt.date, dt.date]:
        today = self.clock().astimezone(ZoneInfo(schedule["timezone"])).date()
        return today, today + dt.timedelta(days=HORIZON_DAYS)

    # ── what a hospital offers ──
    def set_doctor(self, listing_id: str, name: str, hours: list[tuple[int, str, str]]) -> str:
        """Add a doctor or replace their hours. They can be booked only at times the hospital is also open."""
        for _, opens, closes in hours:
            dt.time.fromisoformat(opens), dt.time.fromisoformat(closes)
        with self._open() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT doctor_id FROM doctors WHERE listing_id = ? AND name = ?", (listing_id, name)).fetchone()
            doctor_id = row["doctor_id"] if row else str(uuid.uuid4())
            if not row:
                db.execute("INSERT INTO doctors VALUES (?,?,?)", (doctor_id, listing_id, name))
            db.execute("DELETE FROM doctor_hours WHERE doctor_id = ?", (doctor_id,))
            db.executemany("INSERT INTO doctor_hours VALUES (?,?,?,?)", [(doctor_id, *h) for h in hours])
            db.execute("COMMIT")
        return doctor_id

    def set_tests(self, listing_id: str, names: list[str]) -> None:
        with self._open() as db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("DELETE FROM tests WHERE listing_id = ?", (listing_id,))
            db.executemany("INSERT INTO tests VALUES (?,?)", [(listing_id, n) for n in names])
            db.execute("COMMIT")

    def set_free_consultation(self, listing_id: str, offered: bool) -> None:
        with self._open() as db:
            db.execute("INSERT OR REPLACE INTO options VALUES (?,?)", (listing_id, int(offered)))

    def offerings(self, listing_id: str) -> dict:
        with self._open() as db:
            doctors = [{"doctor_id": d["doctor_id"], "name": d["name"], "hours": [dict(h) for h in db.execute(
                "SELECT weekday, opens, closes FROM doctor_hours WHERE doctor_id = ? ORDER BY weekday, opens", (d["doctor_id"],))]}
                for d in db.execute("SELECT doctor_id, name FROM doctors WHERE listing_id = ? ORDER BY name", (listing_id,)).fetchall()]
            tests = [r["name"] for r in db.execute("SELECT name FROM tests WHERE listing_id = ? ORDER BY name", (listing_id,))]
            option = db.execute("SELECT free_consultation FROM options WHERE listing_id = ?", (listing_id,)).fetchone()
        return {"doctors": doctors, "tests": tests, "free_consultation": bool(option and option["free_consultation"])}

    def doctor(self, listing_id: str, doctor_id: str) -> dict | None:
        return next((d for d in self.offerings(listing_id)["doctors"] if d["doctor_id"] == doctor_id), None)

    # ── free times ──
    def free(self, listing_id: str, schedule: dict, day: dt.date, doctor: dict | None = None) -> list[str]:
        """Free times that day; with a doctor, only those inside that doctor's hours too. One appointment per hospital
        and time, whoever it is with."""
        first, last = self.window(schedule)
        if not first <= day <= last:
            return []
        zone = ZoneInfo(schedule["timezone"])
        step = dt.timedelta(minutes=schedule["slot_minutes"])
        earliest = self.clock() + LEAD
        offered = []
        for row in schedule["hours"]:
            if row["weekday"] != day.weekday():
                continue
            at = dt.datetime.combine(day, dt.time.fromisoformat(row["opens"]))
            end = dt.datetime.combine(day, dt.time.fromisoformat(row["closes"]))
            while at + step <= end:
                if at.replace(tzinfo=zone) >= earliest:
                    offered.append(at.strftime(FORMAT))
                at += step
        with self._open() as db:
            taken = {r[0] for r in db.execute(
                "SELECT starts_at FROM appointments WHERE listing_id = ? AND cancelled_at IS NULL AND starts_at LIKE ?",
                (listing_id, f"{day.isoformat()}T%"))}
        if doctor is not None:
            end_of = lambda slot: (dt.datetime.strptime(slot, FORMAT) + step).strftime("%H:%M")  # noqa: E731
            spans = [h for h in doctor["hours"] if h["weekday"] == day.weekday()]
            offered = [s for s in offered if any(h["opens"] <= s[11:] and end_of(s) <= h["closes"] for h in spans)]
        return [s for s in offered if s not in taken]

    def match(self, listing_id: str, schedule: dict, day: dt.date, time: dt.time, doctor: dict | None = None) -> dict:
        """Set what the person wants against what is free: that time if it is free, else the closest ones."""
        wanted = time.hour * 60 + time.minute
        gap = lambda slot: abs(int(slot[11:13]) * 60 + int(slot[14:16]) - wanted)  # noqa: E731
        found: list[str] = []
        last = self.window(schedule)[1]
        current = day
        while current <= last and len(found) < SUGGESTIONS:
            found += sorted(self.free(listing_id, schedule, current, doctor), key=lambda s: (gap(s), s))[: SUGGESTIONS - len(found)]
            current += dt.timedelta(days=1)
        exact = f"{day.isoformat()}T{time.strftime('%H:%M')}"
        return {"requested": exact, "requested_available": exact in found, "slots": sorted(found)}

    # ── booking ──
    def book(self, listing_id: str, starts_at: str, name: str, phone: str, email: str | None,
             doctor_id: str | None = None, free_consultation: bool = False) -> str:
        schedule = self.schedule(listing_id)
        try:
            start = dt.datetime.strptime(starts_at, FORMAT)
        except ValueError as exc:
            raise SlotNotOffered from exc
        if schedule is None:
            raise SlotNotOffered
        doctor = self.doctor(listing_id, doctor_id) if doctor_id else None
        if (doctor_id and doctor is None) or (free_consultation and not self.offerings(listing_id)["free_consultation"]):
            raise SlotNotOffered
        if starts_at not in self.free(listing_id, schedule, start.date(), doctor):
            with self._open() as db:
                if db.execute("SELECT 1 FROM appointments WHERE listing_id = ? AND starts_at = ? AND cancelled_at IS NULL",
                              (listing_id, starts_at)).fetchone():
                    raise SlotTaken
            raise SlotNotOffered
        now = self.clock()
        starts_utc = start.replace(tzinfo=ZoneInfo(schedule["timezone"])).astimezone(dt.timezone.utc)
        with self._open() as db:
            db.execute("BEGIN IMMEDIATE")
            upcoming = db.execute("SELECT count(*) FROM appointments WHERE phone = ? AND cancelled_at IS NULL AND starts_utc > ?",
                                  (phone, now.isoformat())).fetchone()[0]
            if upcoming >= MAX_UPCOMING_PER_PHONE:
                db.execute("ROLLBACK")
                raise TooManyBookings
            for _ in range(5):
                reference = "MGF-{}-{}".format(*("".join(secrets.choice(ALPHABET) for _ in range(4)) for _ in range(2)))
                try:
                    db.execute("INSERT INTO appointments (reference, listing_id, starts_at, starts_utc, name, phone, email, consented_at, "
                               "created_at, doctor_name, free_consultation) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                               (reference, listing_id, starts_at, starts_utc.isoformat(), name, phone, email, now.isoformat(), now.isoformat(),
                                doctor and doctor["name"], int(free_consultation)))
                except sqlite3.IntegrityError as exc:
                    if "reference" in str(exc):
                        continue
                    db.execute("ROLLBACK")
                    raise SlotTaken from exc
                if db.execute("SELECT 1 FROM notify WHERE listing_id = ? AND confirmed_at IS NOT NULL", (listing_id,)).fetchone():
                    db.execute("INSERT INTO outbox (reference, kind, timezone, slot_minutes, created_at, next_try_at) VALUES (?,'booked',?,?,?,?)",
                               (reference, schedule["timezone"], schedule["slot_minutes"], now.isoformat(), now.isoformat()))
                db.execute("COMMIT")
                return reference
            db.execute("ROLLBACK")
        raise RuntimeError("could not make a unique reference")

    # ── for the person running the service ──
    def appointments(self) -> list[dict]:
        with self._open() as db:
            return [dict(r) for r in db.execute("SELECT * FROM appointments ORDER BY starts_utc")]

    def cancel(self, reference: str) -> bool:
        now = self.clock().isoformat()
        with self._open() as db:
            db.execute("BEGIN IMMEDIATE")
            done = db.execute("UPDATE appointments SET cancelled_at = ? WHERE reference = ? AND cancelled_at IS NULL",
                              (now, reference)).rowcount == 1
            if done:  # a hospital that was to be told of the booking is told it is off
                db.execute("INSERT INTO outbox (reference, kind, timezone, slot_minutes, created_at, next_try_at) "
                           "SELECT reference, 'cancelled', timezone, slot_minutes, ?, ? FROM outbox WHERE reference = ? AND kind = 'booked'",
                           (now, now, reference))
            db.execute("COMMIT")
        return done

    # ── where a hospital is told ──
    def set_address(self, listing_id: str, address: str) -> str:
        """Record a bookings address. It receives nothing about anyone until the code returned here is confirmed."""
        code = "".join(secrets.choice(ALPHABET) for _ in range(8))
        with self._open() as db:
            db.execute("INSERT OR REPLACE INTO notify VALUES (?,?,?,NULL)", (listing_id, address, hashlib.sha256(code.encode()).hexdigest()))
        return code

    def confirm_address(self, listing_id: str, code: str) -> bool:
        with self._open() as db:
            return db.execute("UPDATE notify SET confirmed_at = ?, code_hash = NULL WHERE listing_id = ? AND code_hash = ?",
                              (self.clock().isoformat(), listing_id, hashlib.sha256(code.strip().upper().encode()).hexdigest())).rowcount == 1

    def address(self, listing_id: str) -> str | None:
        """The confirmed bookings address, or None."""
        with self._open() as db:
            row = db.execute("SELECT address FROM notify WHERE listing_id = ? AND confirmed_at IS NOT NULL", (listing_id,)).fetchone()
        return row["address"] if row else None

    def has_address(self, listing_id: str) -> bool:
        """Any address at all, confirmed or still waiting."""
        with self._open() as db:
            return db.execute("SELECT 1 FROM notify WHERE listing_id = ?", (listing_id,)).fetchone() is not None

    # ── the send queue ──
    def claim_due(self) -> list[dict]:
        now = self.clock()
        with self._open() as db:
            db.execute("BEGIN IMMEDIATE")
            rows = [dict(r) for r in db.execute(
                "SELECT o.id, o.reference, o.kind, o.timezone, o.slot_minutes, a.starts_at, a.name, a.phone, a.email, a.doctor_name, a.free_consultation, n.address "
                "FROM outbox o JOIN appointments a ON a.reference = o.reference "
                "LEFT JOIN notify n ON n.listing_id = a.listing_id AND n.confirmed_at IS NOT NULL "
                "WHERE o.sent_at IS NULL AND o.failed_at IS NULL AND o.next_try_at <= ? "
                # a cancellation never overtakes the booking it cancels
                "AND NOT EXISTS (SELECT 1 FROM outbox e WHERE e.reference = o.reference AND e.id < o.id AND e.sent_at IS NULL AND e.failed_at IS NULL) "
                "ORDER BY o.id LIMIT 20", (now.isoformat(),))]
            db.executemany("UPDATE outbox SET next_try_at = ? WHERE id = ?", [((now + LEASE).isoformat(), r["id"]) for r in rows])
            db.execute("COMMIT")
        return rows

    def sent(self, notice_id: int) -> None:
        with self._open() as db:
            db.execute("UPDATE outbox SET sent_at = ?, attempts = attempts + 1, last_error = NULL WHERE id = ?", (self.clock().isoformat(), notice_id))

    def not_sent(self, notice_id: int, error: str) -> bool:
        """Note a failed try. True when it was the last one."""
        now = self.clock()
        with self._open() as db:
            db.execute("BEGIN IMMEDIATE")
            attempts = db.execute("SELECT attempts FROM outbox WHERE id = ?", (notice_id,)).fetchone()[0] + 1
            last = attempts > len(RETRY_AFTER)
            wait = dt.timedelta() if last else RETRY_AFTER[attempts - 1]
            db.execute("UPDATE outbox SET attempts = ?, next_try_at = ?, failed_at = ?, last_error = ? WHERE id = ?",
                       (attempts, (now + wait).isoformat(), now.isoformat() if last else None, error, notice_id))
            db.execute("COMMIT")
        return last

    def retry(self, reference: str) -> int:
        with self._open() as db:
            return db.execute("UPDATE outbox SET failed_at = NULL, attempts = 0, next_try_at = ? WHERE reference = ? AND sent_at IS NULL",
                              (self.clock().isoformat(), reference)).rowcount

    def notices(self, reference: str | None = None) -> list[dict]:
        with self._open() as db:
            return [dict(r) for r in db.execute("SELECT * FROM outbox WHERE ?1 IS NULL OR reference = ?1 ORDER BY id", (reference,))]
