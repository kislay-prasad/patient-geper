import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../services/api-client";

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export interface Loaded<T> { data: T | null; loading: boolean; error: string | null; errorObj: unknown; reload: () => void; }

/** Load on mount / when deps change; ignores stale responses. */
export function useLoad<T>(fn: (signal: AbortSignal) => Promise<T>, deps: unknown[]): Loaded<T> {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string | null; errorObj: unknown }>({ data: null, loading: true, error: null, errorObj: null });
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn); fnRef.current = fn;
  useEffect(() => {
    const ac = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null, errorObj: null }));
    fnRef.current(ac.signal).then(
      (data) => { if (!ac.signal.aborted) setState({ data, loading: false, error: null, errorObj: null }); },
      (e) => { if (!ac.signal.aborted) setState({ data: null, loading: false, error: errorMessage(e), errorObj: e }); },
    );
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

/** Wrap a submit handler so it cannot run twice concurrently. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const inflight = useRef(false);
  const run = useCallback(async (fn: () => Promise<void>) => {
    if (inflight.current) return;
    inflight.current = true; setBusy(true);
    try { await fn(); } finally { inflight.current = false; setBusy(false); }
  }, []);
  return { busy, run };
}
