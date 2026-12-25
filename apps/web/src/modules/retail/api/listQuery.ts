import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";

/** A list's page and search, narrowed to a branch when one is chosen. */
export function listQuery(q: ServerTableQuery, branchId?: string) {
  const base = buildQueryString(q);
  if (!branchId) return base;
  return `${base}${base ? "&" : "?"}branchId=${branchId}`;
}
