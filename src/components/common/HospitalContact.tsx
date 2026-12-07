import type { Account } from "../../types/api";

/** The hospital's own contact details, when it has recorded any. */
export function HospitalContact({ account }: { account: Account }) {
  if (!account.organisation_phone && !account.organisation_email) return null;
  return (
    <p>
      {account.organisation_phone && <>Phone: {account.organisation_phone}<br /></>}
      {account.organisation_email && <>Email: <a href={`mailto:${account.organisation_email}`}>{account.organisation_email}</a></>}
    </p>
  );
}
