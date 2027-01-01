import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Employee } from "../../employees/api";
import type { Task } from "../api";
import { formatDate } from "./format";

export function BoardCard(props: {
  task: Task;
  employeeById: Map<string, Employee>;
  onOpen: () => void;
  onDelete: () => void;
  onDropBefore: (draggedId: string) => void;
  onArrow: (key: string) => void;
}) {
  const { t } = useTranslation();
  const { task, employeeById } = props;
  const names = task.assigneeIds
    .map((id) => employeeById.get(id)?.name ?? t("tasks.unknownPerson"))
    .join(", ");

  return (
    <article
      draggable
      tabIndex={0}
      aria-label={`${task.taskKey} ${task.title}`}
      className="flex cursor-grab flex-col gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] p-2 text-sm"
      onDragStart={(event) =>
        event.dataTransfer.setData("text/plain", task.id)
      }
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        props.onDropBefore(event.dataTransfer.getData("text/plain"));
      }}
      onKeyDown={(event) => {
        // Keys pressed on a button inside the card are that button's.
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter") props.onOpen();
        if (event.key.startsWith("Arrow")) {
          event.preventDefault();
          props.onArrow(event.key);
        }
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <small className="text-[var(--text-muted)]">
          {task.taskKey} · {t(`tasks.type.${task.type}`)}
        </small>
        <button
          type="button"
          aria-label={t("tasks.delete")}
          onClick={props.onDelete}
        >
          <Trash2 size={13} aria-hidden="true" />
        </button>
      </div>
      <button type="button" className="text-start" onClick={props.onOpen}>
        {task.title}
      </button>
      <small>
        {t(`tasks.priority.${task.priority}`)}
        {task.dueDate && ` · ${formatDate(task.dueDate)}`}
        {task.storyPoints != null && ` · ${task.storyPoints} SP`}
      </small>
      <small>{names || t("tasks.unassigned")}</small>
    </article>
  );
}
