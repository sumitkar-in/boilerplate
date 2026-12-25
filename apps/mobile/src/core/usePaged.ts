import { useCallback, useEffect, useState } from 'react';

const PAGE_SIZE = 20;

/** A server-paged list that grows with "Load more". */
export function usePaged<T>(fetchPage: (limit: number, offset: number) => Promise<{ rows: T[]; total: number }>) {
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');

  const load = useCallback(async (offset: number) => {
    try {
      const page = await fetchPage(PAGE_SIZE, offset);
      setRows(current => (offset ? [...current, ...page.rows] : page.rows));
      setTotal(page.total);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load');
    }
  }, [fetchPage]);

  useEffect(() => void load(0), [load]);

  return { rows, error, hasMore: rows.length < total, more: () => load(rows.length), reload: () => load(0) };
}
