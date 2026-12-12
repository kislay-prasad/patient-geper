import { useState } from "react";
import { dialable } from "../../utils/format";
import { mapsLink, partsWanted, type Contact, type Wanted } from "../../utils/soma-contact";

/** What the patient asked for, on screen: the number to tap or copy, the address to open in Google Maps. */
export function SomaContact({ contact, wanted }: { contact: Contact; wanted: Wanted }) {
  const [copied, setCopied] = useState(false);
  const parts = partsWanted(wanted);
  const name = contact.name;
  const phone = parts.phone ? contact.phone : null;
  const email = parts.email ? contact.email : null;
  const address = parts.address ? contact.address : null;
  const number = phone ? dialable(phone) : null;
  const copy = () => { void navigator.clipboard?.writeText(phone!).then(() => setCopied(true), () => {}); };
  return (
    <div className="soma-contact">
      <p><strong>{name}</strong></p>
      {phone && <p className="soma-contact-number">{number ? <a href={`tel:${number}`}>{phone}</a> : phone}</p>}
      {phone && (
        <p className="soma-contact-actions">
          {number && <a className="soma-contact-button" href={`tel:${number}`}>Call</a>}
          <button type="button" className="soma-contact-button" onClick={copy}>{copied ? "Copied" : "Copy number"}</button>
        </p>
      )}
      {email && <p className="break"><a href={`mailto:${email}`}>{email}</a></p>}
      {address && (
        <>
          <p>{address}</p>
          <p className="soma-contact-actions"><a className="soma-contact-button" href={mapsLink(contact)} target="_blank" rel="noopener noreferrer">Open in Google Maps</a></p>
        </>
      )}
    </div>
  );
}
