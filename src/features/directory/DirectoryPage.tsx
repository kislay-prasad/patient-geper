import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../authentication/session";

/** The directory's own frame. Open to anyone, signed in or not: it shows no patient data and changes none. */
export function DirectoryPage({ title, children }: { title: string; children: ReactNode }) {
  const { status } = useSession();
  useEffect(() => { document.title = `${title} · MY GE FILE`; }, [title]);
  return (
    <div className="directory">
      <header className="directory-bar">
        <Link to="/" className="directory-brand">MY GE FILE</Link>
        {status === "authenticated"
          ? <Link className="btn btn-small" to="/portal/dashboard">Back to your portal</Link>
          : <Link className="btn btn-small" to="/portal/login">Sign In</Link>}
      </header>
      <main className="directory-main">{children}</main>
    </div>
  );
}

const regions = new Intl.DisplayNames(["en"], { type: "region" });
export const countryName = (code: string) => regions.of(code) ?? code;
export const place = (h: { city: string; region: string | null; country: string }) =>
  [h.city, h.region, countryName(h.country)].filter(Boolean).join(", ");
