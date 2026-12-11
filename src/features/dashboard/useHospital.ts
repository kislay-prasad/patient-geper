// The signed-in patient's own hospital, as the public directory lists it, with what it offers for booking. The only link
// between the two is an exactly equal name that exactly one listing has; otherwise booking is not offered.
import { useLoad } from "../../hooks/useLoad";
import { booking } from "../../services/booking";
import { directory } from "../../services/directory";
import { patient } from "../../services/patient";

export async function loadHospital(signal: AbortSignal) {
  const account = await patient.getAccount(signal);
  const name = account.organisation_name;
  const matches = (await directory.search({ q: name }, signal)).items.filter((h) => h.name === name);
  const listing = matches.length === 1 ? matches[0] : null;
  return { phone: account.organisation_phone, listingId: listing?.listing_id ?? null, schedule: listing ? await booking.schedule(listing.listing_id, signal) : null };
}

export const useHospital = () => useLoad(loadHospital);
