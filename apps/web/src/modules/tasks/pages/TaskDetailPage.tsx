import { KeyResults } from "../components/detail/KeyResults";
import { Documents } from "../components/detail/Documents";
import { Description } from "../components/detail/Description";
import { ApprovalBanner } from "../components/detail/ApprovalBanner";
import { TASK_LIMITS } from "@boilerplate/contracts";
import { Button } from "@boilerplate/ui-common";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { DeleteTaskDialog } from "../components/DeleteTaskDialog";
import { Attachments } from "../components/detail/Attachments";
import { Checklist } from "../components/detail/Checklist";
import { ProjectSelect } from "../components/detail/ProjectSelect";
import { TaskActions } from "../components/detail/TaskActions";
import { Comments } from "../components/detail/Comments";
import { Relations } from "../components/detail/Relations";
import { ReuseTask } from "../components/detail/ReuseTask";
import { SharedTask } from "../components/detail/SharedTask";
import { Shares } from "../components/detail/Shares";
import { Restriction } from "../components/detail/Restriction";
import { Reminders } from "../components/detail/Reminders";
import { Sidebar } from "../components/detail/Sidebar";
import { TimeLogs } from "../components/detail/TimeLogs";
import { useEmployees } from "../hooks/useEmployees";
import { GroupingsContext, useGroupings } from "../hooks/useGroupings";
import { StatusesContext, useStatuses } from "../hooks/useStatuses";
import { useTaskDetail } from "../hooks/useTaskDetail";
import type { TaskDetail, TaskInput, TaskSprint } from "../api";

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
  if (!task) return <section aria-busy="true" />;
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

/** The full page. Separate, so that nothing a reader may not load is asked for. */
function TaskEditor({
  task,
  sprints,
  reload,
  update,
}: {
  task: TaskDetail;
  sprints: TaskSprint[];
  reload: () => Promise<void>;
  update: (patch: TaskInput) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { employees } = useEmployees();
  const { statuses } = useStatuses(task.projectId);
  const { groupings } = useGroupings(task.projectId);
  const [deleting, setDeleting] = useState(false);

  return (
    <section
      aria-label={task.taskKey}
      className="task-detail-page"
    >
      <nav aria-label="Breadcrumb" className="task-detail-breadcrumb">
        <Link to={`/tasks?project=${task.projectId}`}>{t("tasks.title")}</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span>{task.taskKey}</span>
      </nav>
      <div className="task-detail-layout">
        <main className="task-detail-main">
          <ApprovalBanner task={task} statuses={statuses} reload={reload} />
          <div className="task-detail-titlebar">
            <input
              key={task.title}
              aria-label={t("tasks.fields.title")}
              className="task-detail-title"
              maxLength={TASK_LIMITS.titleLength}
              defaultValue={task.title}
              onBlur={(event) => {
                const title = event.target.value.trim();
                if (!title) event.target.value = task.title;
                else if (title !== task.title) void update({ title });
              }}
            />
            <TaskActions
              task={task}
              reload={reload}
              onDelete={() => setDeleting(true)}
            />
          </div>
          <Description
            key={task.id}
            value={task.description}
            onSave={(description) => update({ description })}
          />
          {task.type === "goal" && <KeyResults key={`results-${task.id}`} taskId={task.id} />}
          <Checklist task={task} reload={reload} />
          <Relations task={task} reload={reload} />
          <Attachments task={task} reload={reload} />
          <Documents taskId={task.id} />
          <Restriction taskId={task.id} />
          <Shares task={task} />
          <Reminders taskId={task.id} />
          <ReuseTask taskId={task.id} />
          <TimeLogs task={task} reload={reload} />
          <Comments task={task} employees={employees} reload={reload} />
        </main>
        <div className="task-detail-side">
          <ProjectSelect task={task} reload={reload} />
          <StatusesContext.Provider value={statuses}>
            <GroupingsContext.Provider value={groupings}>
              <Sidebar
                task={task}
                sprints={sprints}
                employees={employees}
                onChange={(patch) => void update(patch)}
              />
            </GroupingsContext.Provider>
          </StatusesContext.Provider>
        </div>
      </div>
      <DeleteTaskDialog
        task={deleting ? task : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate(`/tasks?project=${task.projectId}`)}
      />
    </section>
  );
}
