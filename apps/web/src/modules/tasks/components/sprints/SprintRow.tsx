import { useDraggable, useDroppable } from "@dnd-kit/core";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import type { Task } from "../../api";

export type Move = { up?: () => void; down?: () => void };

export function SprintRow({
  task,
  move,
  canEdit,
}: {
  task: Task;
  move?: Move;
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: task.id,
    disabled: !canEdit,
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
      {canEdit && (
        <button
          type="button"
          {...listeners}
          {...attributes}
          aria-label={task.taskKey}
        >
          <GripVertical size={14} aria-hidden="true" />
        </button>
      )}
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

export function SprintGroup(props: {
  id: string;
  title: string;
  children: ReactNode;
}) {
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
