import { Select } from "@boilerplate/ui-common";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  listProjects,
  updateTask,
  type TaskDetail,
  type TaskProject,
} from "../../api";
import { useAction } from "../../hooks/useAction";
import { projectLabel } from "../format";

/** Which project the task belongs to; changing it moves the task. */
export function ProjectSelect({
  task,
  reload,
}: {
  task: TaskDetail;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const [projects, setProjects] = useState<TaskProject[]>([]);

  useEffect(() => {
    void run(async () => setProjects(await listProjects()));
  }, [run]);

  return (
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
  );
}
