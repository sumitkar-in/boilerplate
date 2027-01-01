import type { TaskGroupBy, TaskStatus } from "@boilerplate/contracts";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Task, TaskProject } from "../api";
import { useBoard } from "../hooks/useBoard";
import { useEmployees } from "../hooks/useEmployees";
import type { FilterState } from "../hooks/useFilters";
import { GroupingsContext, useGroupings } from "../hooks/useGroupings";
import { StatusesContext, useStatuses } from "../hooks/useStatuses";
import { useMayChange } from "../hooks/useMayChange";
import { useTaskList } from "../hooks/useTaskList";
import type { Workspace } from "../hooks/useWorkspace";
import { CalendarView } from "./schedule/CalendarView";
import { TimelineView } from "./schedule/TimelineView";
import { ShownHere } from "./ShownHere";
import { Swimlanes } from "./Swimlanes";
import { ViewBar } from "./ViewBar";
import { BulkBar } from "./BulkBar";
import { CsvActions } from "./CsvActions";
import { DeleteTaskDialog } from "./DeleteTaskDialog";
import { FilterBar } from "./FilterBar";
import { ListView } from "./ListView";
import { SprintsView } from "./sprints/SprintsView";
import { TaskDialog } from "./TaskDialog";

/** The board, list or sprint view of one project. */
export function ProjectView({
  project,
  workspace,
  filters,
  creating,
  onCreate,
  statusVersion,
}: {
  project: TaskProject;
  workspace: Workspace;
  filters: FilterState;
  creating: TaskStatus | null;
  onCreate: (status: TaskStatus | null) => void;
  statusVersion: unknown;
}) {
  const { statuses } = useStatuses(project.id, statusVersion);
  const { groupings } = useGroupings(project.id, statusVersion);
  // An empty status asks for the project's usual first one.
  const first =
    statuses.find((s) => s.key === "todo")?.key ?? statuses[0]?.key ?? "";
  const navigate = useNavigate();
  const canEdit = useMayChange()(project.id);
  const { employees, byId } = useEmployees();
  const board = useBoard(
    project.id,
    filters.query,
    statuses.map((s) => s.key).join(","),
    workspace.view === "board",
  );
  const list = useTaskList(
    project.id,
    filters.query,
    workspace.view === "list",
  );
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [groupBy, setGroupBy] = useState<TaskGroupBy>("none");
  const open = (task: Task) => navigate(`/tasks/${task.taskKey}`);
  const reload = () => {
    void board.reload();
    void list.reload();
  };

  return (
    <StatusesContext.Provider value={statuses}>
      <GroupingsContext.Provider value={groupings}>
      {(workspace.view === "board" || workspace.view === "list") && (
        <>
          <FilterBar state={filters} employees={employees} />
          <ViewBar
            view={workspace.view}
            groupBy={groupBy}
            filters={filters}
            onView={workspace.setView}
            onGroupBy={(next) => {
              setGroupBy(next);
              list.table.onSortChange(
                next === "none"
                  ? null
                  : {
                      key: next,
                      direction: next === "priority" ? "desc" : "asc",
                    },
              );
            }}
          />
          <CsvActions projectId={project.id} canImport={canEdit} onImported={reload} />
        </>
      )}
      {workspace.view === "board" && (
        <Swimlanes canEdit={canEdit} groupBy={groupBy} board={board} employeeById={byId} onCreate={onCreate} onOpen={open} onDelete={setDeleting} />
      )}
      {workspace.view === "list" && (
        <>
          {list.selected.length > 0 && (
            <BulkBar ids={list.selected} sprints={workspace.sprints} employees={employees} onDone={reload} />
          )}
          <ListView groupBy={groupBy} list={list} employeeById={byId} onOpen={open} onDelete={setDeleting} />
        </>
      )}
      {(workspace.view === "board" || workspace.view === "list") && (
        <ShownHere projectId={project.id} />
      )}
      {workspace.view === "calendar" && <CalendarView projectId={project.id} />}
      {(workspace.view === "timeline" || workspace.view === "gantt") && (
        <TimelineView
          key={workspace.view}
          projectId={project.id}
          gantt={workspace.view === "gantt"}
          employeeById={byId}
        />
      )}
      {workspace.view === "sprints" && (
        <SprintsView projectId={project.id} sprints={workspace.sprints} reload={workspace.reload} />
      )}
      {creating !== null && first && (
        <TaskDialog
          projectId={project.id}
          status={creating || first}
          sprints={workspace.sprints.filter((s) => s.status !== "closed")}
          fields={workspace.fields}
          employees={employees}
          onClose={() => onCreate(null)}
          onCreated={(task) => {
            onCreate(null);
            open(task);
          }}
        />
      )}
      <DeleteTaskDialog task={deleting} onClose={() => setDeleting(null)} onDeleted={reload} />
    </GroupingsContext.Provider>
    </StatusesContext.Provider>
  );
}
