import { useEffect, useRef, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { BackLink, Card, Empty, Gate, Notice } from "../../components/common/ui";
import { useLoad } from "../../hooks/useLoad";
import { ApiError } from "../../services/api-client";
import { useSession } from "../authentication/session";
import { rememberBooked } from "../../utils/appointments";
import { booking, type Booked, type Match, type OpeningHours } from "../../services/booking";
import { directory, type Hospital } from "../../services/directory";
import { bookingProblem, hoursByDay, slotText, zoneName } from "../../utils/booking-text";
import { formatDate } from "../../utils/format";
import { DirectoryPage } from "./DirectoryPage";

// Instant appointment for genetic consultation. A time is confirmed only when the booking service says so. Times are the
// hospital's own; nothing typed here is kept in the browser, and no health information is asked.

function Hours({ hours }: { hours: OpeningHours[] }) {
  return <ul className="opening-hours">{hoursByDay(hours).map((h) => <li key={h.day}><strong>{h.day}</strong> {h.text}</li>)}</ul>;
}

function Confirmation({ booked, hospital }: { booked: Booked; hospital: Hospital }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return (
    <section className="card booked" aria-labelledby="booked">
      <h2 id="booked" ref={heading} tabIndex={-1}>Your appointment is booked</h2>
      <p>Your reference code</p>
      <p className="booking-reference">{booked.reference}</p>
      <p><strong>{booked.hospital_name}</strong><br />{slotText(booked.starts_at)} ({zoneName(booked.timezone)})</p>
      <Notice tone="warn" title="Write the code down now">
        <p>It is not sent by text or email, and this page does not keep it.</p>
        <p>{booked.sending_to_hospital ? "We are sending your request to the hospital." : "The hospital is not yet notified automatically."} {hospital.phone ? `Call ${hospital.phone}` : "Contact the hospital"} to confirm before you travel, and to change or cancel.</p>
      </Notice>
    </section>
  );
}

function BookingForm({ hospital, first, last, onBooked }: { hospital: Hospital; first: string; last: string; onBooked: (b: Booked) => void }) {
  const { patient } = useSession();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [found, setFound] = useState<Match | null>(null);
  const [slot, setSlot] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const look = async () => {
    const match = await booking.match(hospital.listing_id, date, time);
    setFound(match);
    setSlot(match.requested_available ? match.requested : "");
  };

  const check = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!date || !time || date < first || date > last) { setError(`Choose a date from ${formatDate(first)} to ${formatDate(last)}, and a time.`); return; }
    setBusy(true);
    setError(null);
    try { await look(); } catch (err) { setFound(null); setError(bookingProblem(err)); } finally { setBusy(false); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!slot) { setError("Choose one of the free times."); return; }
    if (name.trim().length < 2 || !phone.trim()) { setError("Enter your name and phone number."); return; }
    if (!consent) { setError("Tick the box to let your details be used for this appointment."); return; }
    setBusy(true);
    setError(null);
    try {
      const made = await booking.book({ listing_id: hospital.listing_id, starts_at: slot, name: name.trim(), phone: phone.trim(), email: email.trim() || undefined, consent });
      rememberBooked(patient?.patient_id, made);
      onBooked(made);
    } catch (err) {
      setError(bookingProblem(err));
      // the list is out of date: show what is free now
      if (err instanceof ApiError && ["slot_taken", "slot_not_offered"].includes(err.detail)) await look().catch(() => setFound(null));
    } finally {
      setBusy(false);
    }
  };

  const changed = (set: (v: string) => void) => (v: string) => { set(v); setFound(null); setSlot(""); setError(null); };

  return (
    <>
      {error && <Notice tone="danger">{error}</Notice>}
      <form className="card booking-form" onSubmit={check} noValidate aria-label="Availability">
        <h2>When would you like to come?</h2>
        <div className="booking-when">
          <div><label htmlFor="date">Preferred date</label><input id="date" type="date" min={first} max={last} value={date} onChange={(e) => changed(setDate)(e.target.value)} required /></div>
          <div><label htmlFor="time">Preferred time</label><input id="time" type="time" value={time} onChange={(e) => changed(setTime)(e.target.value)} required /></div>
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy}>Check availability</button>
      </form>

      {found && (found.slots.length === 0 ? (
        <Empty title="No free times from that date"><p>Try an earlier date, or contact the hospital.</p></Empty>
      ) : (
        <form className="card booking-form" onSubmit={submit} noValidate aria-label="Your appointment">
          <p role="status">{found.requested_available ? `${slotText(found.requested)} is free.` : "That time is not available. These are the closest free times."}</p>
          <fieldset>
            <legend>Free times</legend>
            {found.slots.map((s) => (
              <label key={s} className="choice"><input type="radio" name="slot" value={s} checked={slot === s} onChange={() => setSlot(s)} />{slotText(s)}</label>
            ))}
          </fieldset>
          <label htmlFor="name">Your name</label>
          <input id="name" autoComplete="name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} required />
          <label htmlFor="phone">Phone number</label>
          <input id="phone" type="tel" autoComplete="tel" value={phone} maxLength={24} onChange={(e) => setPhone(e.target.value)} required />
          <label htmlFor="booking-email">Email (optional)</label>
          <input id="booking-email" type="email" autoComplete="email" value={email} maxLength={320} onChange={(e) => setEmail(e.target.value)} />
          <label className="choice">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            Share these details with {hospital.name}, including by email, to arrange this appointment.
          </label>
          <p className="muted">Please do not enter any health information.</p>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Please wait…" : "Book appointment"}</button>
        </form>
      ))}
    </>
  );
}

export function Appointment() {
  const { listingId = "" } = useParams();
  const load = useLoad(async (s) => ({ hospital: await directory.hospital(listingId, s), schedule: await booking.schedule(listingId, s) }), listingId);
  const [booked, setBooked] = useState<Booked | null>(null);
  return (
    <DirectoryPage title="Instant appointment">
      <BackLink to={`/hospitals/${listingId}`}>Back to the hospital</BackLink>
      <h1>Genetic consultation appointment</h1>
      <Gate load={load}>
        {({ hospital, schedule }) => (
          <>
            <p className="muted">{hospital.name}</p>
            {hospital.synthetic && <p className="directory-synthetic">Synthetic test hospital: no real appointment is made</p>}
            {booked ? <Confirmation booked={booked} hospital={hospital} /> : !schedule.bookable ? (
              <Empty title="Online appointments are not available here yet"><p>Please contact the hospital.</p></Empty>
            ) : (
              <>
                <Card title="Consultation hours">
                  <Hours hours={schedule.hours} />
                  <p className="muted">Hospital time: {zoneName(schedule.timezone)}. Appointments are {schedule.slot_minutes} minutes.</p>
                </Card>
                <BookingForm hospital={hospital} first={schedule.first_date} last={schedule.last_date} onBooked={setBooked} />
              </>
            )}
          </>
        )}
      </Gate>
    </DirectoryPage>
  );
}
