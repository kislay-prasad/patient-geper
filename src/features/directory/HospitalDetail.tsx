import { Link, useParams } from "react-router-dom";
import { BackLink, Card, Empty, Gate } from "../../components/common/ui";
import { useLoad } from "../../hooks/useLoad";
import { ApiError } from "../../services/api-client";
import { booking } from "../../services/booking";
import { directory } from "../../services/directory";
import { dialable, formatDate } from "../../utils/format";
import { countryName, DirectoryPage } from "./DirectoryPage";
import { Logo } from "./HospitalList";

export function HospitalDetail() {
  const { listingId = "" } = useParams();
  const load = useLoad((s) => directory.hospital(listingId, s), listingId);
  const missing = load.errorObj instanceof ApiError && [404, 422].includes(load.errorObj.status);
  // asked separately: if the booking service is away, the hospital's details still show, without the button
  const schedule = useLoad((s) => booking.schedule(listingId, s), listingId);
  return (
    <DirectoryPage title={load.data?.name ?? "Hospital"}>
      <BackLink to="/hospitals">All hospitals</BackLink>
      {missing ? (
        <><h1>This hospital is not listed</h1><Empty title="Nothing to show"><p>It may have been removed from the directory.</p></Empty></>
      ) : (
        <Gate load={load}>
          {(h) => {
            const number = h.phone ? dialable(h.phone) : null;
            const address = [h.address_line1, h.address_line2, [h.city, h.postal_code].filter(Boolean).join(" "), h.region, countryName(h.country)].filter(Boolean);
            return (
              <>
                <Logo hospital={h} />
                <h1>{h.name}</h1>
                {h.synthetic && <p className="directory-synthetic">Synthetic test hospital</p>}
                <div className="split">
                  <Card title="Contact">
                    <address>{address.map((line, i) => <span key={i}>{line}<br /></span>)}</address>
                    {h.phone && <p>Phone: {h.phone}</p>}
                    {h.email && <p className="break">Email: {h.email}</p>}
                    <p className="contact-actions">
                      {number && <a className="btn btn-primary" href={`tel:${number}`}>Call</a>}
                      {h.email && <a className="btn" href={`mailto:${h.email}`}>Email</a>}
                      {schedule.data?.bookable && <Link className="btn" to={`/hospitals/${h.listing_id}/appointment`}>Book instant appointment</Link>}
                    </p>
                    {!schedule.loading && !schedule.data?.bookable && <p className="muted">Online appointments are not available for this hospital yet.</p>}
                    <p className="muted">Details last confirmed on {formatDate(h.confirmed_on)}.</p>
                  </Card>
                  <Card title="Services">
                    {h.services.length > 0 ? <ul>{h.services.map((s) => <li key={s}>{s}</li>)}</ul> : <p>This hospital has not listed its services.</p>}
                    <p className="muted">Online registration and test ordering are not available yet. Contact the hospital for a patient account or to ask about its genetic tests.</p>
                  </Card>
                </div>
              </>
            );
          }}
        </Gate>
      )}
    </DirectoryPage>
  );
}
