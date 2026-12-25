import { useServerTable } from "@boilerplate/ui-common";
import { useCallback, useEffect, useState } from "react";
import { listTasks, type Task, type TaskListParams } from "../api";
import { useAction } from "./useAction";

export function useTaskList(projectId: string, query: TaskListParams) {
  const run = useAction();
  const table = useServerTable();
  const [rows, setRows] = useState<Task[] | null>(null);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const { sort, page, pageSize, setPage } = table;

  useEffect(() => {
    void Promise.resolve().then(() => setPage(0));
    // A new project or filter starts from the first page.
  }, [projectId, query]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    await run(async () => {
      const result = await listTasks({
        ...query,
        projectId: projectId || undefined,
        sortBy: sort?.key,
        sortDir: sort?.direction,
        limit: pageSize,
        offset: page * pageSize,
      });
      setRows(result.rows);
      setTotal(result.total);
      setSelected([]);
    });
  }, [projectId, query, sort, page, pageSize, run]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return { table, rows, total, selected, setSelected, reload: load };
}
