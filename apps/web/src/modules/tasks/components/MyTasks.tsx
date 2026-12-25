import { useMemo, useState } from "react";
import type { Task } from "../api";
import { DeleteTaskDialog } from "./DeleteTaskDialog";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useEmployees } from "../hooks/useEmployees";
import { useTaskList } from "../hooks/useTaskList";
import { ListView } from "./ListView";

/** Everything assigned to you, across projects. */
export function MyTasks() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { byId } = useEmployees();
  const query = useMemo(() => ({ mine: true }), []);
  const list = useTaskList("", query);
  const [deleting, setDeleting] = useState<Task | null>(null);

  return (
    <section aria-label={t("tasks.scope.mine")}>
      <ListView
        list={list}
        employeeById={byId}
        onOpen={(task) => navigate(`/tasks/${task.taskKey}`)}
        onDelete={setDeleting}
      />
      <DeleteTaskDialog
        task={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={list.reload}
      />
    </section>
  );
}
