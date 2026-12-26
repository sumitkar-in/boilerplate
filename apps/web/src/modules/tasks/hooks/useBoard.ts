import { useToast } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";
import {
  TASK_LIMITS,
  type TaskStatus,
} from "@boilerplate/contracts";
import { useCallback, useEffect, useState } from "react";
import { listTasks, moveTask, type Task, type TaskListParams } from "../api";
import { useAction } from "./useAction";

export type Column = { rows: Task[]; total: number };

/** One server page per status column, ordered by card position. */
export function useBoard(
  projectId: string,
  query: TaskListParams,
  /** The project's status keys in board order, comma separated. */
  keys: string,
) {
  const run = useAction();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const [columns, setColumns] = useState<Record<string, Column>>({});
  const [pages, setPages] = useState<Record<string, number>>({});

  const load = useCallback(async () => {
    const statuses = query.status
      ? [query.status]
      : keys.split(",").filter(Boolean);
    await run(async () => {
      const results = await Promise.all(
        statuses.map((status) =>
          listTasks({
            ...query,
            projectId,
            status,
            sortBy: "position",
            sortDir: "asc",
            limit: Math.min(
              500,
              TASK_LIMITS.boardPageSize * (pages[status] ?? 1),
            ),
          }),
        ),
      );
      setColumns(
        Object.fromEntries(statuses.map((status, i) => [status, results[i]])),
      );
    });
  }, [projectId, query, pages, keys, run]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return {
    columns,
    reload: load,
    loadMore: (status: TaskStatus) =>
      setPages((current) => ({
        ...current,
        [status]: (current[status] ?? 1) + 1,
      })),
    move: async (
      id: string,
      target: { status: TaskStatus; afterId?: string; beforeId?: string },
    ) => {
      await run(async () => {
        const moved = await moveTask(id, target);
        if (moved.pendingApproval)
          showToast(t("tasks.approval.requested"), "success");
      });
      await load();
    },
  };
}
