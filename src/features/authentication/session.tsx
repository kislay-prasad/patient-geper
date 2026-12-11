import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { forgetAppointments, forgetPhone } from "../../utils/soma-settings";
import { ApiError, onSessionEvent } from "../../services/api-client";
import { auth } from "../../services/auth";
import { patient as patientApi } from "../../services/patient";
import type { Patient } from "../../types/api";

export type SessionStatus = "loading" | "authenticated" | "anonymous" | "password_change_required" | "error";
/** Why the sign-in page is being shown. */
export type EndReason = "expired" | "signed_out" | "sign_out_unconfirmed" | "password_changed" | null;

interface Session {
  status: SessionStatus;
  patient: Patient | null;
  ended: EndReason;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  end: (reason: EndReason) => void;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [me, setMe] = useState<Patient | null>(null);
  const [ended, setEnded] = useState<EndReason>(null);
  const statusRef = useRef(status);
  statusRef.current = status;

  const end = useCallback((reason: EndReason) => {
    setMe(null);
    setEnded(reason);
    setStatus("anonymous");
  }, []);

  const refresh = useCallback(async () => {
    try {
      const record = await patientApi.getProfile();
      setMe(record);
      setEnded(null);
      setStatus("authenticated");
    } catch (e) {
      setMe(null);
      if (e instanceof ApiError && e.passwordChangeRequired) setStatus("password_change_required");
      else if (e instanceof ApiError && e.isUnauthorized) setStatus("anonymous");
      else setStatus("error");
    }
  }, []);

  const signOut = useCallback(async () => {
    forgetPhone(); // the next person at this computer must not be offered it
    forgetAppointments(); // nor see this patient's appointments
    let reason: EndReason = "signed_out";
    try {
      await auth.logout();
    } catch (e) {
      // a 401 means there is no session left to end; anything else means we do not know that it ended
      if (!(e instanceof ApiError && e.isUnauthorized)) reason = "sign_out_unconfirmed";
    }
    end(reason);
  }, [end]);

  // asked once for the whole application
  const asked = useRef(false);
  useEffect(() => {
    if (!asked.current) { asked.current = true; void refresh(); }
  }, [refresh]);

  useEffect(
    () => onSessionEvent((reason) => {
      if (reason === "password_change_required") { setMe(null); setStatus("password_change_required"); }
      // "expired" only means something to a person who was signed in
      else if (statusRef.current === "authenticated" || statusRef.current === "password_change_required") end("expired");
    }),
    [end],
  );

  const value = useMemo(() => ({ status, patient: me, ended, refresh, signOut, end }), [status, me, ended, refresh, signOut, end]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const v = useContext(Ctx);
  if (!v) throw new Error("SessionProvider is missing");
  return v;
}
