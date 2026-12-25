import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { listShownTasks } from "../api";
import { useAction } from "../hooks/useAction";

/** Tasks that belong to other projects and are shown in this one. */
export function ShownHere({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listShownTasks>>>(
    [],
  );

  useEffect(() => {
    void run(async () => setRows(await listShownTasks(projectId)));
  }, [projectId, run]);

  if (!rows.length) return null;
  return (
    <section aria-label={t("tasks.shares.fromOthers")} className="card">
      <h2>{t("tasks.shares.fromOthers")}</h2>
      {rows.map((task) => (
        <p key={task.id}>
          <Link to={`/tasks/${task.taskKey}`}>
            {task.taskKey} {task.title}
          </Link>{" "}
          <small>{task.statusName ?? task.status}</small>
        </p>
      ))}
    </section>
  );
}
