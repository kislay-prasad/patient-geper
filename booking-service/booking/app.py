"""
The public booking API. Anonymous: it reads no cookie and knows nothing about patients or their records.

It stores a name, a phone number and optionally an email for each appointment, and passes them to the hospital's confirmed
bookings address (booking/notify.py; today only into local files). It offers NO route that reads them back,
and does not put them in logs or error answers. Which hospitals exist is asked of the public directory, so a hospital
that is not listed there cannot be booked.
"""

import datetime as dt
import json
import logging
import os
import re
import time
import urllib.error
import urllib.request
import uuid
from collections import deque
from typing import Callable, Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from booking.notify import FileTransport, run_forever
from booking.store import SlotNotOffered, SlotTaken, Store, TooManyBookings

REQUESTS_PER_WINDOW = 120
BOOKINGS_PER_WINDOW = 20
WINDOW_SECONDS = 600
CACHE_SECONDS = 60


class Booking(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    listing_id: uuid.UUID
    starts_at: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$")
    name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=7, max_length=24)
    email: Optional[str] = Field(default=None, max_length=320)
    consent: bool
    doctor_id: Optional[uuid.UUID] = None
    free_consultation: bool = False


def directory_lookup(base: str) -> Callable[[str], Optional[dict]]:
    """The listing as the public directory shows it, or None if it is not listed. Remembered briefly."""
    seen: dict[str, tuple[float, Optional[dict]]] = {}

    def lookup(listing_id: str) -> Optional[dict]:
        hit = seen.get(listing_id)
        if hit and time.monotonic() - hit[0] < CACHE_SECONDS:
            return hit[1]
        try:
            with urllib.request.urlopen(f"{base}/directory/hospitals/{listing_id}", timeout=5) as answer:  # noqa: S310
                listing = json.load(answer)
        except urllib.error.HTTPError as exc:
            if exc.code != 404:
                raise
            listing = None
        if len(seen) > 1000:
            seen.clear()
        seen[listing_id] = (time.monotonic(), listing)
        return listing

    return lookup


def create_app(store: Store, lookup: Callable[[str], Optional[dict]], environment: str, mail: bool = False) -> FastAPI:
    """`mail`: something here can send notices to hospitals."""
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    # per process and per address; behind a proxy the real limit belongs there
    used: dict[tuple[str, str], deque] = {}

    def limit(request: Request, kind: str, allowed: int) -> None:
        now = time.monotonic()
        if len(used) > 5000:
            used.clear()
        recent = used.setdefault((request.client.host if request.client else "", kind), deque())
        while recent and now - recent[0] > WINDOW_SECONDS:
            recent.popleft()
        if len(recent) >= allowed:
            raise HTTPException(429, "too_many_requests")
        recent.append(now)

    def listed(listing_id: uuid.UUID) -> dict:
        try:
            listing = lookup(str(listing_id))
        except OSError as exc:
            raise HTTPException(503, "directory_unavailable") from exc
        # a synthetic test hospital can be booked only where this is a development set-up
        if listing is None or (listing.get("synthetic") and environment != "development"):
            raise HTTPException(404, "not_found")
        return listing

    def open_schedule(listing_id: str) -> Optional[dict]:
        # outside development a hospital that cannot be told about a booking does not take any
        if environment != "development" and not (mail and store.address(listing_id)):
            return None
        return store.schedule(listing_id)

    @app.middleware("http")
    async def private(request: Request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, exc: RequestValidationError):
        return JSONResponse({"detail": "invalid"}, status_code=422)  # nothing that was sent is repeated back

    @app.get("/readyz")
    def ready():
        return {"ready": True}

    @app.get("/booking/hospitals/{listing_id}")
    def hours(listing_id: uuid.UUID, request: Request):
        limit(request, "read", REQUESTS_PER_WINDOW)
        listed(listing_id)
        schedule = open_schedule(str(listing_id))
        offered = store.offerings(str(listing_id))
        if schedule is None:
            return {"bookable": False, **offered}
        first, last = store.window(schedule)
        return {"bookable": True, **schedule, **offered, "first_date": first.isoformat(), "last_date": last.isoformat()}

    @app.get("/booking/hospitals/{listing_id}/slots")
    def slots(listing_id: uuid.UUID, date: dt.date, at: str, request: Request, doctor: Optional[uuid.UUID] = None):
        limit(request, "read", REQUESTS_PER_WINDOW)
        listed(listing_id)
        schedule = open_schedule(str(listing_id))
        if schedule is None:
            raise HTTPException(404, "not_found")
        if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", at):
            raise HTTPException(422, "invalid")
        first, last = store.window(schedule)
        if not first <= date <= last:
            raise HTTPException(422, "invalid")
        chosen = store.doctor(str(listing_id), str(doctor)) if doctor else None
        if doctor and chosen is None:
            raise HTTPException(404, "not_found")
        return store.match(str(listing_id), schedule, date, dt.time.fromisoformat(at), chosen)

    @app.post("/booking/appointments", status_code=201)
    def book(booking: Booking, request: Request):
        # JSON only: a form on another site cannot send it without the browser asking this service first
        if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
            raise HTTPException(415, "json_only")
        limit(request, "book", BOOKINGS_PER_WINDOW)
        digits = re.sub(r"[\s().-]", "", booking.phone)
        email = booking.email or None
        if (not booking.consent or not re.fullmatch(r"\+?\d{7,15}", digits)
                or any(ord(c) < 32 for c in booking.name)
                or (email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email))):
            raise HTTPException(422, "invalid")
        listing = listed(booking.listing_id)
        if open_schedule(str(booking.listing_id)) is None:
            raise HTTPException(422, "slot_not_offered")
        try:
            reference = store.book(str(booking.listing_id), booking.starts_at, booking.name, digits, email,
                                   str(booking.doctor_id) if booking.doctor_id else None, booking.free_consultation)
        except SlotTaken as exc:
            raise HTTPException(409, "slot_taken") from exc
        except SlotNotOffered as exc:
            raise HTTPException(422, "slot_not_offered") from exc
        except TooManyBookings as exc:
            raise HTTPException(429, "too_many_bookings") from exc
        schedule = store.schedule(str(booking.listing_id))
        return {"reference": reference, "hospital_name": listing["name"], "starts_at": booking.starts_at, "timezone": schedule["timezone"],
                # true means a notice is waiting to be sent, NOT that the hospital has received it
                "sending_to_hospital": mail and bool(store.notices(reference))}

    return app


def from_environment() -> FastAPI:
    """uvicorn booking.app:from_environment --factory"""
    environment = os.environ.get("BOOKING_ENVIRONMENT", "production")
    store = Store(os.environ["BOOKING_DB"])
    # writing mail to files is for development only; there is no real sending yet, so elsewhere there is none
    folder = os.environ.get("BOOKING_MAIL_DIR") if environment == "development" else None
    if folder:
        logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
        run_forever(store, FileTransport(folder))
    return create_app(store, directory_lookup(os.environ["BOOKING_DIRECTORY_URL"].rstrip("/")), environment, mail=bool(folder))
