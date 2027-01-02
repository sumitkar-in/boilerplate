import { useServerTable } from "@boilerplate/ui-common";
import { useCallback, useEffect, useState } from "react";
import { listTasks, type Task, type TaskListParams } from "../api";
import { useLatest } from "./useLatest";

export function useTaskList(
  projectId: string,
  query: TaskListParams,
  /** Nothing is asked for while the list is not on screen. */
  shown = true,
) {
  const latest = useLatest();
  const table = useServerTable();
  const [rows, setRows] = useState<Task[] | null>(null);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const { sort, page, pageSize, setPage } = table;

  // A new project or filter starts from the first page, before anything is asked for.
  const [asked, setAsked] = useState({ projectId, query });
  if (asked.projectId !== projectId || asked.query !== query) {
    setAsked({ projectId, query });
    setPage(0);
  }

  const load = useCallback(async () => {
    if (!shown) return;
    await latest(
      () =>
        listTasks({
          ...query,
          projectId: projectId || undefined,
          sortBy: sort?.key,
          sortDir: sort?.direction,
          limit: pageSize,
          offset: page * pageSize,
        }),
      (result) => {
        setRows(result.rows);
        setTotal(result.total);
        setSelected([]);
        // The last page emptied, by a delete for instance: show the one before.
        if (!result.rows.length && page > 0)
          setPage(Math.max(0, Math.ceil(result.total / pageSize) - 1));
      },
    );
  }, [projectId, query, sort, page, pageSize, latest, setPage, shown]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return { table, rows, total, selected, setSelected, reload: load };
}
