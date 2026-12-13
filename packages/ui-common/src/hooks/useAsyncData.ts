import { useCallback, useEffect, useRef, useState } from "react";

export interface AsyncData<T> {
  data: T | null;
  /** True until the first response (or failure) arrives, and again during a reload. */
  loading: boolean;
  /** The failure message, or '' when the last load succeeded. */
  error: string;
  reload: () => Promise<void>;
}

/**
 * Loads data when `load` changes and on demand. Pass a stable `load` (useCallback) whose identity changes only
 * when its inputs do. A slower earlier response never overwrites a newer one, and nothing is set after unmount.
 * For server-paged tables use `useServerTable` with this; for small reference lists this is enough.
 */
export function useAsyncData<T>(
  load: () => Promise<T>,
  fallbackError = "Could not load",
): AsyncData<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const id = ++latest.current;
    setLoading(true);
    try {
      const result = await load();
      if (id !== latest.current) return;
      setData(result);
      setError("");
    } catch (e) {
      if (id !== latest.current) return;
      setError(e instanceof Error && e.message ? e.message : fallbackError);
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [load, fallbackError]);

  useEffect(() => {
    // Deferred so the first state updates do not run synchronously inside the effect.
    const timer = setTimeout(() => void reload(), 0);
    return () => {
      clearTimeout(timer);
      latest.current++; // invalidates any in-flight response
    };
  }, [reload]);

  return { data, loading, error, reload };
}
