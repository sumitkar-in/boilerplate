import { useCallback } from "react";
import { useServerTable, useAsyncData } from "@boilerplate/ui-common";
import type { ListResult } from "../../api";
import type { Paging } from "../../api/receivables";

/**
 * Server-paged list for endpoints that take only page parameters plus their own filters (bills, settlements).
 * Keep `filters` referentially stable (useMemo); on a filter change call `table.setPage(0)`.
 */
export function usePagedList<R extends ListResult<unknown>, F extends object>(
  fetcher: (p: F & Paging) => Promise<R>,
  filters: F,
  fallbackError: string,
) {
  const table = useServerTable();
  const { page, pageSize } = table;
  const load = useCallback(
    () => fetcher({ ...filters, limit: pageSize, offset: page * pageSize }),
    [fetcher, filters, page, pageSize],
  );
  const state = useAsyncData(load, fallbackError);
  return { table, ...state };
}
