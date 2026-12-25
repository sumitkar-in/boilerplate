import { useCallback, useEffect, useState } from 'react';

/** Loads once, and again on demand. `error` is a message fit to show. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');

  const run = useCallback(async (work: () => Promise<unknown>) => {
    try {
      await work();
      setError('');
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
      return false;
    }
  }, []);

  const reload = useCallback(async () => setData(await load()), [load]);
  useEffect(() => void run(reload), [run, reload]);

  return { data, error, run, reload };
}
