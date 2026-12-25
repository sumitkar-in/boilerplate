/** Postgres takes at most 65535 bind parameters a query; long id lists are asked for in parts. */
const CHUNK = 10_000;

export function inChunks<T>(ids: readonly T[]): T[][] {
  const unique = [...new Set(ids)];
  const out: T[][] = [];
  for (let i = 0; i < unique.length; i += CHUNK)
    out.push(unique.slice(i, i + CHUNK));
  return out;
}
