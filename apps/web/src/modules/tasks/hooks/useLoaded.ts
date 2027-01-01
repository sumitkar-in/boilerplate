import { useCallback, useEffect, useState } from "react";
import { useLatest } from "./useLatest";

/** Loads on mount and whenever `load` changes, which must be stable. `loading` is true while there is nothing to show yet. */
export function useLoaded<T>(load: () => Promise<T>) {
  const latest = useLatest();
  const [data, setData] = useState<T | null>(null);
  // The load that last answered, well or badly.
  const [answered, setAnswered] = useState<{ load: unknown } | null>(null);
  const reload = useCallback(async () => {
    await latest(load, setData);
    setAnswered({ load });
  }, [latest, load]);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);
  return { data, loading: data === null && answered?.load !== load, reload };
}
