import type {
  TaskPriority,
  TaskStatus,
  TaskType,
} from "@boilerplate/contracts";
import { useEffect, useMemo, useState } from "react";

export type Filters = {
  search: string;
  status: TaskStatus | "";
  type: TaskType | "";
  priority: TaskPriority | "";
  assigneeIds: string[];
  mine: boolean;
  overdue: boolean;
  archived: boolean;
};

const EMPTY: Filters = {
  search: "",
  status: "",
  type: "",
  priority: "",
  assigneeIds: [],
  mine: false,
  overdue: false,
  archived: false,
};

const SEARCH_DELAY_MS = 250;

/** Filter state, and the matching server query parameters. */
export function useFilters() {
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(
      () => setSearch(filters.search.trim()),
      SEARCH_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [filters.search]);

  const { status, type, priority, assigneeIds, mine, overdue, archived } =
    filters;
  const query = useMemo(
    () => ({
      search: search || undefined,
      status: status || undefined,
      type: type || undefined,
      priority: priority || undefined,
      assigneeIds: assigneeIds.join(",") || undefined,
      mine: mine || undefined,
      overdue: overdue || undefined,
      archived: archived || undefined,
    }),
    [search, status, type, priority, assigneeIds, mine, overdue, archived],
  );

  return {
    filters,
    query,
    active: JSON.stringify(filters) !== JSON.stringify(EMPTY),
    change: (patch: Partial<Filters>) =>
      setFilters((current) => ({ ...current, ...patch })),
    clear: () => setFilters(EMPTY),
  };
}
export type FilterState = ReturnType<typeof useFilters>;
