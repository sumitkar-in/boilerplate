import { Button, Select } from "@boilerplate/ui-common";
import { Archive, ArchiveRestore, Copy, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  cloneTask,
  listProjects,
  setTaskArchived,
  updateTask,
  type TaskDetail,
  type TaskProject,
} from "../../api";
import { useAction } from "../../hooks/useAction";
import { projectLabel } from "../format";

/** Copy, move, archive and delete. */
export function TaskActions({
  task,
  reload,
  onDelete,
}: {
  task: TaskDetail;
  reload: () => Promise<void>;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<TaskProject[]>([]);

  useEffect(() => {
    void run(async () => setProjects(await listProjects()));
  }, [run]);

  const archived = !!task.archivedAt;
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Select
        label={t("tasks.actions.project")}
        value={task.projectId}
        options={projects
          .filter((p) => !p.archivedAt || p.id === task.projectId)
          .map((p) => ({ value: p.id, label: projectLabel(p) }))}
        onChange={(e) =>
          void run(
            () => updateTask(task.id, { projectId: e.target.value }),
            t("tasks.saved"),
          ).then(reload)
        }
      />
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          void run(async () => {
            const copy = await cloneTask(task.id);
            navigate(`/tasks/${copy.taskKey}`);
          })
        }
      >
        <Copy size={14} aria-hidden="true" /> {t("tasks.actions.clone")}
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          void run(() => setTaskArchived(task.id, !archived)).then(reload)
        }
      >
        {archived ? (
          <ArchiveRestore size={14} aria-hidden="true" />
        ) : (
          <Archive size={14} aria-hidden="true" />
        )}{" "}
        {t(archived ? "tasks.actions.restore" : "tasks.actions.archive")}
      </Button>
      <Button variant="ghost" aria-label={t("tasks.delete")} onClick={onDelete}>
        <Trash2 size={16} aria-hidden="true" />
      </Button>
    </div>
  );
}
