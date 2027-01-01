import { DndContext } from "@dnd-kit/core";
import { Button } from "@boilerplate/ui-common";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  rankTask,
  updateTask,
  type TaskListParams,
  type TaskSprint,
} from "../../api";
import { useAction } from "../../hooks/useAction";
import { useTaskGroups } from "../../hooks/useTaskGroups";
import { SprintGroup, SprintRow, type Move } from "./SprintRow";

const BACKLOG = "backlog";

/** Drag tasks between open sprints and the ranked backlog of open work. */
export function SprintTasks({
  projectId,
  sprints,
  canEdit,
}: {
  projectId: string;
  sprints: TaskSprint[];
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const open = sprints.filter((s) => s.status !== "closed");
  const paramsOf = useCallback(
    (key: string): TaskListParams => ({
      projectId,
      sortBy: "backlogRank",
      sortDir: "asc",
      ...(key === BACKLOG
        ? { backlog: true, q: "is:open" }
        : { sprintId: key }),
    }),
    [projectId],
  );
  const { groups, reload, loadMore } = useTaskGroups(
    [...open.map((s) => s.id), BACKLOG].join(","),
    paramsOf,
  );
  // Closing or deleting a sprint moves its tasks, so a new list of sprints means new lists of tasks.
  const seen = useRef(sprints.length);
  useEffect(() => {
    if (seen.current === sprints.length) return;
    seen.current = sprints.length;
    void reload();
  }, [sprints.length, reload]);

  const ranked = groups[BACKLOG]?.rows ?? [];
  const rank = (id: string, input: { afterId?: string; beforeId?: string }) =>
    void run(() => rankTask(id, input)).then(reload);
  const moves = (index: number): Move => {
    const { id } = ranked[index];
    return {
      up:
        index > 0
          ? () =>
              rank(id, {
                afterId: ranked[index - 2]?.id,
                beforeId: ranked[index - 1].id,
              })
          : undefined,
      down:
        index < ranked.length - 1
          ? () =>
              rank(id, {
                afterId: ranked[index + 1].id,
                beforeId: ranked[index + 2]?.id,
              })
          : undefined,
    };
  };

  return (
    <DndContext
      onDragEnd={({ active, over }) => {
        const from = Object.keys(groups).find((key) =>
          groups[key].rows.some((task) => task.id === active.id),
        );
        if (!from || !over || from === over.id) return;
        const sprintId = over.id === BACKLOG ? null : String(over.id);
        void run(() => updateTask(String(active.id), { sprintId })).then(
          reload,
        );
      }}
    >
      {[...open, { id: BACKLOG, name: t("tasks.backlog") }].map((group) => {
        const { rows, total } = groups[group.id] ?? { rows: [], total: 0 };
        return (
          <SprintGroup
            key={group.id}
            id={group.id}
            title={`${group.name} (${total})`}
          >
            {rows.map((task, index) => (
              <SprintRow
                key={task.id}
                task={task}
                canEdit={canEdit}
                move={
                  canEdit && group.id === BACKLOG ? moves(index) : undefined
                }
              />
            ))}
            {rows.length < total && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadMore(group.id)}
              >
                {t("tasks.loadMoreIn", {
                  status: group.name,
                  shown: rows.length,
                  total,
                })}
              </Button>
            )}
          </SprintGroup>
        );
      })}
    </DndContext>
  );
}
