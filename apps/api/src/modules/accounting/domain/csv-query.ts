/** A CSV export request's list query is a plain object; `filters` may arrive as the JSON text the list endpoints take. */
export class CsvQueryError extends Error {}

export function normalizeExportQuery(
  query: Record<string, unknown> = {},
): Record<string, unknown> {
  const { filters, ...rest } = query;
  if (filters === undefined || filters === null || filters === '') return rest;
  let parsed: unknown = filters;
  if (typeof filters === 'string') {
    try {
      parsed = JSON.parse(filters);
    } catch {
      throw new CsvQueryError('filters must be a JSON array');
    }
  }
  if (!Array.isArray(parsed))
    throw new CsvQueryError('filters must be an array');
  return { ...rest, filters: parsed };
}
