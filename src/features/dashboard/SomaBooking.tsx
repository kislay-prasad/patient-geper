import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../../services/api-client";
import { rememberBooked } from "../../utils/appointments";
import { booking, type Booked, type Match, type Schedule } from "../../services/booking";
import { bookingProblem, hoursByDay, slotText, zoneName } from "../../utils/booking-text";
import { asksForADoctorByName, namedDoctor } from "../../utils/soma-intent";
import { useSession } from "../authentication/session";

type Open = Extract<Schedule, { bookable: true }>;

/** Booking as a conversation: who, when, which time, confirm. Nothing is booked until "Confirm booking" is pressed. */
export function SomaBooking({ listingId, schedule, phone: hospitalPhone, question, free: askedFree }: {
  listingId: string; schedule: Open; phone: string | null; question: string; free: boolean;
}) {
  const { patient } = useSession();
  const named = namedDoctor(question, schedule.doctors);
  const [who, setWho] = useState<string | null>(named?.doctor_id ?? (schedule.doctors.length ? null : ""));
  const [free, setFree] = useState(askedFree && schedule.free_consultation);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [found, setFound] = useState<Match | null>(null);
  const [slot, setSlot] = useState("");
  const [name, setName] = useState(patient?.name ?? "");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState<Booked | null>(null);
  const doctor = schedule.doctors.find((d) => d.doctor_id === who);

  const look = (day: string, at: string) => {
    setError(""); setSlot("");
    booking.match(listingId, day, at, who || undefined).then(setFound, (e) => { setFound(null); setError(bookingProblem(e)); });
  };
  // the next free times are shown as soon as it is known who they are for
  useEffect(() => { if (who !== null) look(schedule.first_date, "09:00"); }, [who]); // eslint-disable-line react-hooks/exhaustive-deps

  const other = (e: FormEvent) => {
    e.preventDefault();
    if (!date || !time || date < schedule.first_date || date > schedule.last_date) { setError("Choose a date in the next 60 days, and a time."); return; }
    look(date, time);
  };

  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (name.trim().length < 2 || !phone.trim()) { setError("Enter your name and phone number."); return; }
    if (!consent) { setError("Tick the box to let your details be used for this appointment."); return; }
    setBusy(true); setError("");
    try {
      const made = await booking.book({ listing_id: listingId, starts_at: slot, name: name.trim(), phone: phone.trim(), consent, doctor_id: who || undefined, free_consultation: free });
      rememberBooked(patient?.patient_id, made);
      setBooked(made);
    } catch (err) {
      setError(bookingProblem(err));
      if (err instanceof ApiError && ["slot_taken", "slot_not_offered"].includes(err.detail)) look(slot.split("T")[0], slot.split("T")[1]);
    } finally {
      setBusy(false);
    }
  };

  if (booked) return (
    <div role="status">
      <p><strong>Your appointment is booked.</strong></p>
      <p>{slotText(booked.starts_at)} ({zoneName(booked.timezone)}){doctor ? ` with ${doctor.name}` : ""}{free ? ", free consultation" : ""}</p>
      <p>Your reference code<br /><span className="booking-reference">{booked.reference}</span></p>
      <p>Write the code down now: it is not sent to you. {booked.sending_to_hospital ? "We are sending your request to your hospital." : "Your hospital is not yet notified automatically."} {hospitalPhone ? `Call ${hospitalPhone}` : "Contact your hospital"} to confirm, change or cancel.</p>
    </div>
  );

  return (
    <>
      {schedule.doctors.length === 0 && <p>Your hospital has not listed individual doctors, so these are its consultation times.</p>}
      {!named && asksForADoctorByName(question) && <p>I cannot find a doctor of that name at your hospital.</p>}
      {schedule.doctors.length > 0 && (
        <fieldset>
          <legend>Who would you like to see?</legend>
          {[...schedule.doctors.map((d) => [d.doctor_id, d.name]), ["", "Any available time"]].map(([id, label]) => (
            <label key={id} className="choice"><input type="radio" name="soma-doctor" checked={who === id} onChange={() => { setFound(null); setWho(id); }} />{label}</label>
          ))}
        </fieldset>
      )}
      {doctor && (
        <>
          <p><strong>{doctor.name}</strong> sees people:</p>
          <ul className="soma-hours">{hoursByDay(doctor.hours).map((h) => <li key={h.day}>{h.day} {h.text}</li>)}</ul>
        </>
      )}
      {schedule.free_consultation && (
        <label className="choice"><input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} />Free consultation: I am not sure which test to take</label>
      )}
      {error && <p role="alert" className="soma-problem">{error}</p>}
      {who !== null && found && (
        found.slots.length === 0 ? <p role="status">No free times from that date. Try another, or contact your hospital.</p> : (
          <fieldset>
            <legend>{found.requested_available && date ? "Your time is free. Choose it, or another" : "Free times: which suits you?"}</legend>
            {found.slots.map((s) => <label key={s} className="choice"><input type="radio" name="soma-slot" checked={slot === s} onChange={() => setSlot(s)} />{slotText(s)}</label>)}
          </fieldset>
        )
      )}
      {who !== null && !slot && (
        <form onSubmit={other} noValidate aria-label="Another time">
          <p>Or tell me when you are free.</p>
          <label htmlFor="soma-date">Date</label>
          <input id="soma-date" type="date" min={schedule.first_date} max={schedule.last_date} value={date} onChange={(e) => setDate(e.target.value)} />
          <label htmlFor="soma-time">Time</label>
          <input id="soma-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          <button type="submit" className="btn btn-small">Show free times</button>
        </form>
      )}
      {slot && (
        <form onSubmit={confirm} noValidate aria-label="Confirm your appointment">
          <p><strong>{slotText(slot)}</strong>{doctor ? ` with ${doctor.name}` : ""}. Who should your hospital contact?</p>
          <label htmlFor="soma-name">Your name</label>
          <input id="soma-name" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
          <label htmlFor="soma-phone">Phone number</label>
          <input id="soma-phone" type="tel" autoComplete="tel" maxLength={24} value={phone} onChange={(e) => setPhone(e.target.value)} />
          <label className="choice"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />Share these details with my hospital, including by email, to arrange this appointment.</label>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Please wait…" : "Confirm booking"}</button>
        </form>
      )}
    </>
  );
}
