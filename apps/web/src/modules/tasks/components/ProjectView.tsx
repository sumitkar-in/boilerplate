import type { TaskStatus } from "@boilerplate/contracts";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Task, TaskProject } from "../api";
import { useBoard } from "../hooks/useBoard";
import { useEmployees } from "../hooks/useEmployees";
import type { FilterState } from "../hooks/useFilters";
import { useTaskList } from "../hooks/useTaskList";
import type { Workspace } from "../hooks/useWorkspace";
import { Board } from "./Board";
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
}: {
  project: TaskProject;
  workspace: Workspace;
  filters: FilterState;
  creating: TaskStatus | null;
  onCreate: (status: TaskStatus | null) => void;
}) {
  const navigate = useNavigate();
  const { employees, byId } = useEmployees();
  const board = useBoard(project.id, filters.query);
  const list = useTaskList(project.id, filters.query);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const open = (task: Task) => navigate(`/tasks/${task.taskKey}`);
  const reload = () => {
    void board.reload();
    void list.reload();
  };

  return (
    <>
      {workspace.view !== "sprints" && (
        <>
          <FilterBar state={filters} employees={employees} />
          <CsvActions projectId={project.id} onImported={reload} />
        </>
      )}
      {workspace.view === "board" && (
        <Board board={board} employeeById={byId} onCreate={onCreate} onOpen={open} onDelete={setDeleting} />
      )}
      {workspace.view === "list" && (
        <>
          {list.selected.length > 0 && (
            <BulkBar ids={list.selected} sprints={workspace.sprints} employees={employees} onDone={reload} />
          )}
          <ListView list={list} employeeById={byId} onOpen={open} onDelete={setDeleting} />
        </>
      )}
      {workspace.view === "sprints" && (
        <SprintsView projectId={project.id} sprints={workspace.sprints} reload={workspace.reload} />
      )}
      {creating && (
        <TaskDialog
          projectId={project.id}
          status={creating}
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
    </>
  );
}
