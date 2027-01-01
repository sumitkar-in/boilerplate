import { useToast } from "@boilerplate/ui-common";
import type { TaskStatus } from "@boilerplate/contracts";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { moveTask, type TaskListParams } from "../api";
import { useAction } from "./useAction";
import { useTaskGroups } from "./useTaskGroups";

/** One server page per status column, ordered by card position. */
export function useBoard(
  projectId: string,
  query: TaskListParams,
  /** The project's status keys in board order, comma separated. */
  keys: string,
  /** Nothing is asked for while the board is not on screen. */
  shown: boolean,
) {
  const run = useAction();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const paramsOf = useCallback(
    (status: string): TaskListParams => ({
      ...query,
      projectId,
      status,
      sortBy: "position",
      sortDir: "asc",
    }),
    [projectId, query],
  );
  const { groups, reload, loadMore } = useTaskGroups(
    shown ? query.status || keys : "",
    paramsOf,
  );

  return {
    columns: groups,
    reload,
    loadMore: (status: TaskStatus) => void loadMore(status),
    move: async (
      id: string,
      target: { status: TaskStatus; afterId?: string; beforeId?: string },
    ) => {
      await run(async () => {
        const moved = await moveTask(id, target);
        if (moved.pendingApproval)
          showToast(t("tasks.approval.requested"), "success");
      });
      await reload();
    },
  };
}
