import { Button, ConfirmDialog } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { deleteSprint, type TaskSprint } from "../../api";
import { useAction } from "../../hooks/useAction";
import { useMayChange } from "../../hooks/useMayChange";
import { formatDate } from "../format";
import { Burndown } from "./Burndown";
import { CloseSprintDialog } from "./CloseSprintDialog";
import { SprintForm } from "./SprintForm";
import { SprintTasks } from "./SprintTasks";

export function SprintsView({
  projectId,
  sprints,
  reload,
}: {
  projectId: string;
  sprints: TaskSprint[];
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const canEdit = useMayChange()(projectId);
  const [editing, setEditing] = useState<TaskSprint | null>(null);
  const [closing, setClosing] = useState<TaskSprint | null>(null);
  const [deleting, setDeleting] = useState<TaskSprint | null>(null);
  const [version, setVersion] = useState(0);
  const done = () => {
    setEditing(null);
    setClosing(null);
    setDeleting(null);
    setVersion((v) => v + 1);
    void reload();
  };

  return (
    <div
      className={`grid max-md:grid-cols-1 gap-4 ${canEdit ? "lg:grid-cols-[260px_minmax(0,1fr)]" : ""}`}
    >
      {canEdit && (
        <SprintForm
          key={`${editing?.id ?? "new"}-${version}`}
          projectId={projectId}
          sprint={editing}
          onSaved={done}
        />
      )}
      <div className="flex flex-col gap-3">
        {sprints.map((sprint) => (
          <article key={sprint.id} className="rounded-md border border-[var(--border)] p-2">
            <strong>{sprint.name}</strong>{" "}
            <small>
              {t(`tasks.sprint.status.${sprint.status}`)}{" "}
              {formatDate(sprint.startDate)} - {formatDate(sprint.endDate)}
            </small>
            <p>{sprint.goal}</p>
            {canEdit && (
              <>
                <Button variant="ghost" size="sm" onClick={() => setEditing(sprint)}>
                  {t("tasks.edit")}
                </Button>
                {sprint.status !== "closed" && (
                  <Button variant="ghost" size="sm" onClick={() => setClosing(sprint)}>
                    {t("tasks.sprint.close")}
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => setDeleting(sprint)}>
                  {t("tasks.delete")}
                </Button>
              </>
            )}
            {sprint.status === "active" && <Burndown sprintId={sprint.id} />}
          </article>
        ))}
        {!sprints.length && <p>{t("tasks.sprint.empty")}</p>}
        <SprintTasks projectId={projectId} sprints={sprints} canEdit={canEdit} />
      </div>
      {closing && (
        <CloseSprintDialog
          sprint={closing}
          others={sprints}
          onClose={() => setClosing(null)}
          onClosed={done}
        />
      )}
      <ConfirmDialog
        isOpen={deleting !== null}
        title={t("tasks.sprint.deleteTitle")}
        message={t("tasks.sprint.deleteMessage", { name: deleting?.name })}
        confirmLabel={t("tasks.delete")}
        cancelLabel={t("tasks.cancel")}
        danger
        onCancel={() => setDeleting(null)}
        onConfirm={() => void run(() => deleteSprint(deleting!.id)).then(done)}
      />
    </div>
  );
}
