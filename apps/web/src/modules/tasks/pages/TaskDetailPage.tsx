import { Loading } from "../components/Loading";
import { Button } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { SharedTask } from "../components/detail/SharedTask";
import { useTaskDetail } from "../hooks/useTaskDetail";
import { TaskEditor } from "../components/detail/TaskEditor";

export function TaskDetailPage() {
  const { t } = useTranslation();
  const { taskKey = "" } = useParams<{ taskKey: string }>();
  const { task, error, sprints, reload, update } = useTaskDetail(taskKey);
  if (error)
    return (
      <section>
        <h1>{t(`tasks.detail.${error}`, { key: taskKey })}</h1>
        {error === "failed" && (
          <Button variant="outline" onClick={() => void reload()}>
            {t("tasks.retry")}
          </Button>
        )}
        <Link to="/tasks">{t("tasks.detail.back")}</Link>
      </section>
    );
  if (!task)
    return (
      <section aria-busy="true">
        <Loading />
      </section>
    );
  if (task.access === "view" || task.access === "comment")
    return <SharedTask key={task.id} task={task} reload={reload} />;
  return (
    <TaskEditor
      key={task.id}
      task={task}
      sprints={sprints}
      reload={reload}
      update={update}
    />
  );
}
