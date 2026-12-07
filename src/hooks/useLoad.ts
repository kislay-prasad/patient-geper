import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../services/api-client";

export interface Loaded<T> { data: T | null; loading: boolean; error: string | null; errorObj: unknown; reload: () => void }

/** Load on mount and whenever `key` changes; stale answers are ignored. Nothing is kept after the page is left. */
export function useLoad<T>(fn: (signal: AbortSignal) => Promise<T>, key = ""): Loaded<T> {
  const [state, setState] = useState<Omit<Loaded<T>, "reload">>({ data: null, loading: true, error: null, errorObj: null });
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    const ac = new AbortController();
    setState({ data: null, loading: true, error: null, errorObj: null });
    fnRef.current(ac.signal).then(
      (data) => { if (!ac.signal.aborted) setState({ data, loading: false, error: null, errorObj: null }); },
      (e) => { if (!ac.signal.aborted) setState({ data: null, loading: false, error: errorMessage(e), errorObj: e }); },
    );
    return () => ac.abort();
  }, [key, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
