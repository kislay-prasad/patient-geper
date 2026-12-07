import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, onUnauthorized, type Realm } from "./api-client";

// Two independent session providers. Each only ever calls its own realm's endpoints,
// so a staff session can never be used for a portal request or vice-versa.
export type SessionStatus = "loading" | "authenticated" | "anonymous" | "password_change_required" | "error";

interface SessionCtx<T> {
  status: SessionStatus;
  user: T | null;
  expired: boolean;
  refresh: () => Promise<void>;
  /** Drop all local state for this realm (call after logout / password change). */
  clear: () => void;
}

export function createSession<T>(realm: Realm, fetchMe: () => Promise<T>) {
  const Ctx = createContext<SessionCtx<T> | null>(null);

  function Provider({ children }: { children: ReactNode }) {
    const [status, setStatus] = useState<SessionStatus>("loading");
    const [user, setUser] = useState<T | null>(null);
    const [expired, setExpired] = useState(false);

    const refresh = useCallback(async () => {
      try {
        const me = await fetchMe();
        setUser(me); setStatus("authenticated"); setExpired(false);
      } catch (e) {
        setUser(null);
        if (e instanceof ApiError && e.passwordChangeRequired) setStatus("password_change_required");
        else if (e instanceof ApiError && e.isUnauthorized) setStatus("anonymous");
        else setStatus("error");
      }
    }, []);

    const clear = useCallback(() => { setUser(null); setStatus("anonymous"); setExpired(false); }, []);

    useEffect(() => { void refresh(); }, [refresh]);
    useEffect(() => onUnauthorized(realm, () => { setUser(null); setStatus("anonymous"); setExpired(true); }), []);

    const value = useMemo(() => ({ status, user, expired, refresh, clear }), [status, user, expired, refresh, clear]);
    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
  }

  function useSession() {
    const v = useContext(Ctx);
    if (!v) throw new Error("session provider missing");
    return v;
  }
  return { Provider, useSession };
}
