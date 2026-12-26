import { DndContext, useDraggable, useDroppable } from "@dnd-kit/core";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { listTasks, rankTask, updateTask, type Task, type TaskSprint } from "../../api";
import { useAction } from "../../hooks/useAction";

const BACKLOG = "backlog";

function Row({ task, move }: { task: Task; move?: Move }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: task.id,
  });
  return (
    <div
      ref={setNodeRef}
      className="flex items-center gap-2 py-1"
      style={
        transform
          ? { transform: `translate(${transform.x}px, ${transform.y}px)` }
          : undefined
      }
    >
      <button type="button" {...listeners} {...attributes} aria-label={task.taskKey}>
        <GripVertical size={14} aria-hidden="true" />
      </button>
      <button type="button" onClick={() => navigate(`/tasks/${task.taskKey}`)}>
        {task.taskKey} {task.title}
      </button>
      {move && (
        <>
          <button
            type="button"
            disabled={!move.up}
            aria-label={`${t("tasks.sprint.moveUp")}: ${task.taskKey}`}
            onClick={move.up}
          >
            <ArrowUp size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!move.down}
            aria-label={`${t("tasks.sprint.moveDown")}: ${task.taskKey}`}
            onClick={move.down}
          >
            <ArrowDown size={14} aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}

type Move = { up?: () => void; down?: () => void };

function Group(props: { id: string; title: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: props.id });
  return (
    <section
      ref={setNodeRef}
      className={`rounded-md border p-2 ${isOver ? "border-[var(--accent)]" : "border-[var(--border)]"}`}
    >
      <strong>{props.title}</strong>
      {props.children}
    </section>
  );
}

/** Drag tasks between open sprints and the ranked backlog. Shows the top 500 tasks of the project by rank. */
export function SprintTasks({
  projectId,
  sprints,
}: {
  projectId: string;
  sprints: TaskSprint[];
}) {
  const { t } = useTranslation();
  const run = useAction();
  const [tasks, setTasks] = useState<Task[]>([]);
  const open = sprints.filter((s) => s.status !== "closed");

  const load = useCallback(async () => {
    await run(async () =>
      setTasks(
        (
          await listTasks({
            projectId,
            limit: 500,
            sortBy: "backlogRank",
            sortDir: "asc",
          })
        ).rows,
      ),
    );
  }, [projectId, run]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load, sprints]);

  const ranked = tasks.filter((task) => !task.sprintId);
  const rank = (id: string, input: { afterId?: string; beforeId?: string }) =>
    void run(() => rankTask(id, input)).then(load);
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

  const groups = [...open, { id: BACKLOG, name: t("tasks.backlog") }];

  return (
    <DndContext
      onDragEnd={({ active, over }) => {
        const task = tasks.find((item) => item.id === active.id);
        if (!task || !over) return;
        const sprintId = over.id === BACKLOG ? null : String(over.id);
        if (task.sprintId !== sprintId)
          void run(() => updateTask(task.id, { sprintId })).then(load);
      }}
    >
      {groups.map((group) => (
        <Group key={group.id} id={group.id} title={group.name}>
          {tasks
            .filter((task) => (task.sprintId ?? BACKLOG) === group.id)
            .map((task, index) => (
              <Row
                key={task.id}
                task={task}
                move={group.id === BACKLOG ? moves(index) : undefined}
              />
            ))}
        </Group>
      ))}
    </DndContext>
  );
}
