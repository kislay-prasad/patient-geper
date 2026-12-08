import { Link } from "react-router-dom";
import { Gate } from "../../components/common/ui";
import { SomaBooking } from "./SomaBooking";
import { useHospital } from "./useHospital";

/** "tests": what the patient's hospital offers. "booking": an appointment there. Both from what the hospital entered. */
export function SomaServices({ show, question, free, onBook }: { show: "tests" | "booking"; question: string; free: boolean; onBook: (free: boolean) => void }) {
  const load = useHospital();
  return (
    <Gate load={load}>
      {({ listingId, schedule, phone }) => {
        const contact = <p>{phone ? `Call your hospital on ${phone}. ` : ""}<Link to="/portal/support">Contact your hospital</Link></p>;
        if (show === "tests") return (
          <>
            {schedule?.tests.length ? (
              <>
                <p><strong>Tests your hospital offers</strong></p>
                <ul className="soma-hours">{schedule.tests.map((t) => <li key={t}>{t}</li>)}</ul>
              </>
            ) : <p>Your hospital has not published its list of tests here.</p>}
            {schedule?.free_consultation ? (
              <>
                <p>Not sure which test to take? Your hospital offers a free consultation.</p>
                <button type="button" className="btn btn-primary" onClick={() => onBook(true)}>Book a free consultation</button>
              </>
            ) : <><p>Not sure which test to take? Ask your doctor or hospital.</p>{contact}</>}
          </>
        );
        if (!listingId || !schedule?.bookable) return <><p>Online booking is not set up for your hospital.</p>{contact}</>;
        return (
          <>
            {free && !schedule.free_consultation && <p>Your hospital does not offer a free consultation online. You can still book an appointment.</p>}
            <SomaBooking listingId={listingId} schedule={schedule} phone={phone} question={question} free={free} />
          </>
        );
      }}
    </Gate>
  );
}
