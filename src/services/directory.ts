// The public hospital directory. A separate, anonymous service: no cookie or credential is sent to it, and it holds no
// patient data. Its paths are all under /directory/.
import { ApiError, TIMEOUT_MS } from "./api-client";

export interface HospitalCard {
  listing_id: string;
  name: string;
  city: string;
  region: string | null;
  country: string;
  services: string[];
  has_logo: boolean;
  synthetic: boolean;
}

export interface Hospital extends HospitalCard {
  address_line1: string | null;
  address_line2: string | null;
  postal_code: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  confirmed_on: string;
}

export interface Location { country: string; region: string | null; city: string }
export interface Search { q?: string; country?: string; region?: string; city?: string; offset?: number }

export const PAGE_SIZE = 12;

async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  const cancel = () => ac.abort();
  signal.addEventListener("abort", cancel);
  try {
    const res = await fetch(path, { credentials: "omit", headers: { Accept: "application/json" }, signal: ac.signal });
    if (!res.ok) throw new ApiError(res.status, "directory");
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof ApiError || signal.aborted) throw e;
    throw new ApiError(0, "unreachable");
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

export const directory = {
  search(search: Search, signal: AbortSignal) {
    const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
    for (const [key, value] of Object.entries(search)) if (value) params.set(key, String(value));
    return get<{ items: HospitalCard[]; has_more: boolean }>(`/directory/hospitals?${params}`, signal);
  },
  hospital: (id: string, signal: AbortSignal) => get<Hospital>(`/directory/hospitals/${encodeURIComponent(id)}`, signal),
  locations: (signal: AbortSignal) => get<Location[]>("/directory/locations", signal),
  logoUrl: (id: string) => `/directory/hospitals/${encodeURIComponent(id)}/logo`,
};
