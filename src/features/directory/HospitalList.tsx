import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Empty, Gate } from "../../components/common/ui";
import { useLoad } from "../../hooks/useLoad";
import { directory, PAGE_SIZE, type HospitalCard, type Location } from "../../services/directory";
import { useSession } from "../authentication/session";
import { countryName, DirectoryPage, place } from "./DirectoryPage";

const unique = (values: Array<string | null>) => [...new Set(values.filter((v): v is string => !!v))].sort();

function Choice({ id, label, value, options, name, onChange }: { id: string; label: string; value: string; options: string[]; name?: (v: string) => string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Any</option>
        {options.map((o) => <option key={o} value={o}>{name ? name(o) : o}</option>)}
      </select>
    </div>
  );
}

function Filters({ locations, params, apply }: { locations: Location[]; params: URLSearchParams; apply: (changes: Record<string, string>) => void }) {
  const [q, setQ] = useState(params.get("q") ?? "");
  const country = params.get("country") ?? "";
  const region = params.get("region") ?? "";
  const inCountry = locations.filter((l) => !country || l.country === country);
  const inRegion = inCountry.filter((l) => !region || l.region === region);
  const submit = (e: FormEvent) => { e.preventDefault(); apply({ q: q.trim() }); };
  return (
    <form className="card directory-filters" onSubmit={submit} role="search" aria-label="Hospitals">
      <div className="directory-search">
        <label htmlFor="q">Hospital name or city</label>
        <div>
          <input id="q" type="search" maxLength={100} value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="submit" className="btn btn-primary">Search</button>
        </div>
      </div>
      <Choice id="country" label="Country" value={country} options={unique(locations.map((l) => l.country))} name={countryName} onChange={(v) => apply({ country: v, region: "", city: "" })} />
      <Choice id="region" label="State or region" value={region} options={unique(inCountry.map((l) => l.region))} onChange={(v) => apply({ region: v, city: "" })} />
      <Choice id="city" label="City" value={params.get("city") ?? ""} options={unique(inRegion.map((l) => l.city))} onChange={(v) => apply({ city: v })} />
    </form>
  );
}

export function Logo({ hospital }: { hospital: HospitalCard }) {
  // a hospital without a logo gets none: nothing is drawn in its place
  return hospital.has_logo ? <img className="directory-logo" src={directory.logoUrl(hospital.listing_id)} alt="" /> : null;
}

export function HospitalList() {
  const [params, setParams] = useSearchParams();
  const offset = Math.max(0, Number(params.get("offset")) || 0);
  const search = { q: params.get("q") ?? "", country: params.get("country") ?? "", region: params.get("region") ?? "", city: params.get("city") ?? "", offset };
  const locations = useLoad((s) => directory.locations(s));
  const results = useLoad((s) => directory.search(search, s), JSON.stringify(search));
  const filtered = !!(search.q || search.country || search.region || search.city);
  const signedIn = useSession().status === "authenticated";

  const apply = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    next.delete("offset");
    for (const [key, value] of Object.entries(changes)) if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  const turn = (to: number) => {
    const next = new URLSearchParams(params);
    if (to) next.set("offset", String(to)); else next.delete("offset");
    setParams(next);
  };

  return (
    <DirectoryPage title="Get started">
      <h1>Choose your healthcare provider</h1>
      <p className="muted">Find a hospital to explore its available genetic testing services.</p>
      {!signedIn && <p>New here? Online registration is not available yet. Your hospital creates your patient account: choose it below and contact them for access. <Link to="/support">Need help?</Link></p>}
      {locations.data && locations.data.length > 0 && <Filters locations={locations.data} params={params} apply={apply} />}
      <Gate load={results}>
        {({ items, has_more }) => (
          <>
            {items.length === 0 ? (
              filtered || offset
                ? <Empty title="No hospitals match your search"><p>Try a different name or location.</p><button type="button" className="btn" onClick={() => setParams({}, { replace: true })}>Clear search</button></Empty>
                : <Empty title="No hospitals are listed yet"><p>Hospitals appear here once they agree to be listed. If you are already a patient, contact your hospital.</p></Empty>
            ) : (
              <ul className="directory-cards">
                {items.map((h) => (
                  <li key={h.listing_id} className="card">
                    <Logo hospital={h} />
                    <h2><Link to={`/hospitals/${h.listing_id}`}>{h.name}</Link></h2>
                    <p className="muted">{place(h)}</p>
                    {h.synthetic && <p className="directory-synthetic">Synthetic test hospital</p>}
                    {h.services.length > 0 && <ul className="directory-services">{h.services.map((s) => <li key={s}>{s}</li>)}</ul>}
                  </li>
                ))}
              </ul>
            )}
            {(offset > 0 || has_more) && (
              <nav className="pager" aria-label="Pages">
                <button type="button" className="btn" disabled={offset === 0} onClick={() => turn(Math.max(0, offset - PAGE_SIZE))}>Previous</button>
                <button type="button" className="btn" disabled={!has_more} onClick={() => turn(offset + PAGE_SIZE)}>Next</button>
              </nav>
            )}
          </>
        )}
      </Gate>
    </DirectoryPage>
  );
}
