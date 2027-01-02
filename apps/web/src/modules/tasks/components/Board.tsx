import type { TaskStatus } from "@boilerplate/contracts";
import { Button } from "@boilerplate/ui-common";
import { Plus } from "lucide-react";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import type { Employee } from "../../employees/api";
import type { Task } from "../api";
import type { useBoard } from "../hooks/useBoard";
import { StatusesContext } from "../hooks/useStatuses";
import { BoardCard } from "./BoardCard";

export function Board({
  board,
  employeeById,
  onCreate,
  onOpen,
  onDelete,
  canEdit,
  lane,
}: {
  board: ReturnType<typeof useBoard>;
  employeeById: Map<string, Employee>;
  onCreate: (status: TaskStatus) => void;
  onOpen: (task: Task) => void;
  onDelete: (task: Task) => void;
  canEdit: boolean;
  /** One row of a swimlane board: a column's limit is not this row's to show. */
  lane?: boolean;
}) {
  const { t } = useTranslation();
  const all = useContext(StatusesContext);
  const statuses = all.filter((status) => board.columns[status.key]);

  const holds = (id: string) =>
    Object.values(board.columns).some((c) => c.rows.some((t) => t.id === id));

  function arrow(status: TaskStatus, rows: Task[], index: number, key: string) {
    const task = rows[index];
    if (key === "ArrowUp" && index > 0)
      void board.move(task.id, {
        status,
        beforeId: rows[index - 1].id,
        afterId: rows[index - 2]?.id,
      });
    if (key === "ArrowDown" && index < rows.length - 1)
      void board.move(task.id, {
        status,
        afterId: rows[index + 1].id,
        beforeId: rows[index + 2]?.id,
      });
    const step = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0;
    const next = all[all.findIndex((s) => s.key === status) + step];
    if (step && next) void board.move(task.id, { status: next.key });
  }

  return (
    <div className="flex items-start gap-3 overflow-x-auto pb-2">
      {statuses.map(({ key: status, name, wipLimit }) => {
        const { rows, total } = board.columns[status];
        return (
          <section
            key={status}
            aria-label={name}
            className="flex min-w-[220px] flex-1 flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] p-2"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              const id = event.dataTransfer.getData("text/plain");
              // A card from another swimlane would change column but not group, so it stays.
              if (lane && !holds(id)) return;
              const last = rows.at(-1);
              if (id && id !== last?.id)
                void board.move(id, { status, afterId: last?.id });
            }}
          >
            <h3 className="m-0 text-xs font-semibold">
              {name} ({wipLimit && !lane ? `${total}/${wipLimit}` : total})
            </h3>
            {rows.map((task, index) => (
              <BoardCard
                key={task.id}
                task={task}
                canEdit={canEdit}
                employeeById={employeeById}
                onOpen={() => onOpen(task)}
                onDelete={() => onDelete(task)}
                onArrow={(key) => arrow(status, rows, index, key)}
                onDropBefore={(id) => {
                  if (id !== task.id && (!lane || holds(id)))
                    void board.move(id, {
                      status,
                      beforeId: task.id,
                      afterId: rows[index - 1]?.id,
                    });
                }}
              />
            ))}
            {rows.length < total && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => board.loadMore(status)}
              >
                {t("tasks.loadMore")}
              </Button>
            )}
            {canEdit && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onCreate(status)}
              >
                <Plus size={14} aria-hidden="true" />
                {t("tasks.newTask")}
              </Button>
            )}
          </section>
        );
      })}
    </div>
  );
}
