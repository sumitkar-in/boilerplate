import { KeyResults } from "./KeyResults";
import { Documents } from "./Documents";
import { Description } from "./Description";
import { ApprovalBanner } from "./ApprovalBanner";
import { TASK_LIMITS } from "@boilerplate/contracts";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { DeleteTaskDialog } from "../DeleteTaskDialog";
import { Attachments } from "./Attachments";
import { Checklist } from "./Checklist";
import { ProjectSelect } from "./ProjectSelect";
import { TaskActions } from "./TaskActions";
import { Comments } from "./Comments";
import { Relations } from "./Relations";
import { ReuseTask } from "./ReuseTask";
import { Shares } from "./Shares";
import { Restriction } from "./Restriction";
import { Reminders } from "./Reminders";
import { Sidebar } from "./Sidebar";
import { TimeLogs } from "./TimeLogs";
import { useEmployees } from "../../hooks/useEmployees";
import { useFieldDraft } from "../../hooks/useFieldDraft";
import { GroupingsContext, useGroupings } from "../../hooks/useGroupings";
import { StatusesContext, useStatuses } from "../../hooks/useStatuses";
import type { TaskDetail, TaskInput, TaskSprint } from "../../api";

/** The full page. Separate, so that nothing a reader may not load is asked for. */
export function TaskEditor({
  task,
  sprints,
  reload,
  update,
}: {
  task: TaskDetail;
  sprints: TaskSprint[];
  reload: () => Promise<void>;
  update: (patch: TaskInput) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { employees } = useEmployees();
  const { statuses } = useStatuses(task.projectId);
  const { groupings } = useGroupings(task.projectId);
  const [deleting, setDeleting] = useState(false);
  const title = useFieldDraft(task.title, (next) =>
    next.trim() ? update({ title: next.trim() }) : false,
  );

  return (
    <section aria-label={task.taskKey} className="task-detail-page">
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
              {...title}
              aria-label={t("tasks.fields.title")}
              className="task-detail-title"
              maxLength={TASK_LIMITS.titleLength}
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
          {task.type === "goal" && (
            <KeyResults key={`results-${task.id}`} taskId={task.id} />
          )}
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
                onChange={update}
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
