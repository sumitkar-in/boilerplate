/** The API serves at most this many rows at once. */
const MOST = 500;

type Page<T> = { rows: T[]; total: number };

/** The first `want` rows, in as many requests as that takes. */
export async function firstRows<T>(
  want: number,
  fetch: (limit: number, offset: number) => Promise<Page<T>>,
): Promise<Page<T>> {
  const pages = await Promise.all(
    Array.from({ length: Math.ceil(want / MOST) }, (_, i) =>
      fetch(Math.min(MOST, want - i * MOST), i * MOST),
    ),
  );
  return { rows: pages.flatMap((p) => p.rows), total: pages[0].total };
}

/** A page added below what is shown; a row that moved in between is not shown twice. */
export function addRows<T extends { id: string }>(
  shown: Page<T>,
  next: Page<T>,
): Page<T> {
  const ids = new Set(shown.rows.map((r) => r.id));
  return {
    rows: [...shown.rows, ...next.rows.filter((r) => !ids.has(r.id))],
    total: next.total,
  };
}
