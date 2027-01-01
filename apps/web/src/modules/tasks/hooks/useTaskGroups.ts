import { TASK_LIMITS } from "@boilerplate/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { listTasks, type Task, type TaskListParams } from "../api";
import { addRows, firstRows } from "./shown";
import { useAction } from "./useAction";
import { useLatest } from "./useLatest";

export type TaskGroup = { rows: Task[]; total: number };

/** Several lists side by side (board columns, sprints and backlog), each growing by a page on request. */
export function useTaskGroups(
  /** Comma separated, in order. */
  keys: string,
  /** Must be stable. */
  paramsOf: (key: string) => TaskListParams,
) {
  const run = useAction();
  const latest = useLatest();
  const [groups, setGroups] = useState<Record<string, TaskGroup>>({});
  // How much of each is shown, so that a reload after an edit does not fold it up again.
  const shown = useRef<Record<string, number>>({});
  const version = useRef(0);

  const reload = useCallback(async () => {
    version.current++;
    const all = keys.split(",").filter(Boolean);
    if (!all.length) return;
    await latest(
      () =>
        Promise.all(
          all.map((key) =>
            firstRows(
              shown.current[key] ?? TASK_LIMITS.boardPageSize,
              (limit, offset) => listTasks({ ...paramsOf(key), limit, offset }),
            ),
          ),
        ),
      (results) =>
        setGroups(Object.fromEntries(all.map((key, i) => [key, results[i]]))),
    );
  }, [keys, paramsOf, latest]);

  useEffect(() => {
    shown.current = {};
    void Promise.resolve().then(reload);
  }, [reload]);

  const loadMore = async (key: string) => {
    const before = version.current;
    const offset = groups[key]?.rows.length ?? 0;
    await run(async () => {
      const next = await listTasks({
        ...paramsOf(key),
        limit: TASK_LIMITS.boardPageSize,
        offset,
      });
      // The lists were loaded again meanwhile, perhaps for another filter.
      if (before !== version.current) return;
      shown.current[key] = offset + TASK_LIMITS.boardPageSize;
      setGroups((now) =>
        now[key] ? { ...now, [key]: addRows(now[key], next) } : now,
      );
    });
  };

  return { groups, reload, loadMore };
}
