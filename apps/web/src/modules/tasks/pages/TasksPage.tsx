import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Filter, Plus, Settings2 } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  PageHeader,
  ProjectKanbanBoard,
  ProjectSidebarList,
  Tabs,
  useToast,
} from "@boilerplate/ui-common";
import { listEmployees, type Employee } from "../../employees/api";
import { ProjectSettingsModal } from "../components/ProjectSettingsModal";
import { SprintPage } from "../components/SprintPage";
import { SprintGroupedTaskList } from "../components/SprintGroupedTaskList";
import { TaskFilters } from "../components/TaskFilters";
import { TaskModal } from "../components/TaskModal";
import { toProjectKanbanColumns } from "../components/toProjectKanban";
import {
  emptySprintForm,
  sprintToForm,
  type SprintForm,
} from "../components/sprintForm";
import { EMPTY_TASK } from "../components/taskOptions";
import {
  createTaskProject,
  createTask,
  createTaskCustomField,
  createTaskSprint,
  deleteTask,
  deleteTaskSprint,
  listTaskCustomFields,
  listTaskProjects,
  listTaskSprints,
  listTasks,
  updateTaskProject,
  updateTask,
  updateTaskSprint,
  type Task,
  type TaskCustomField,
  type TaskCustomFieldType,
  type TaskInput,
  type TaskPriority,
  type TaskProject,
  type TaskSprint,
  type TaskStatus,
  type TaskType,
} from "../api";

type ViewMode = "kanban" | "list" | "sprints";

export function TasksPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [total, setTotal] = useState(0);
  const [projects, setProjects] = useState<TaskProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [customFields, setCustomFields] = useState<TaskCustomField[]>([]);
  const [sprints, setSprints] = useState<TaskSprint[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>("kanban");
  const [showFilters, setShowFilters] = useState(false);
  const [starredIds, setStarredIds] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<TaskStatus | "">("");
  const [type, setType] = useState<TaskType | "">("");
  const [priority, setPriority] = useState<TaskPriority | "">("");
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isProjectSettingsOpen, setIsProjectSettingsOpen] = useState(false);
  const [form, setForm] = useState<TaskInput>(EMPTY_TASK);
  const [pendingDelete, setPendingDelete] = useState<Task | null>(null);
  const [pendingSprintDelete, setPendingSprintDelete] =
    useState<TaskSprint | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeletingSprint, setIsDeletingSprint] = useState(false);
  const [fieldForm, setFieldForm] = useState<{
    label: string;
    type: TaskCustomFieldType;
    options: string;
  }>({
    label: "",
    type: "text",
    options: "",
  });
  const [projectForm, setProjectForm] = useState({
    id: "",
    name: "",
    code: "",
    description: "",
  });
  const [sprintForm, setSprintForm] = useState<SprintForm>(emptySprintForm());

  const employeeById = useMemo(
    () => new Map(employees.map((employee) => [employee.id, employee])),
    [employees],
  );

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  const load = useCallback(async () => {
    if (!selectedProjectId) {
      setTasks([]);
      setTotal(0);
      return;
    }
    try {
      const filters = priority
        ? JSON.stringify([
            { field: "priority", operator: "equals", value: priority },
          ])
        : undefined;
      const result = await listTasks({
        search: search.trim() || undefined,
        projectId: selectedProjectId,
        status: status || undefined,
        type: type || undefined,
        filters,
        limit: 500,
        offset: 0,
        sortBy: "updatedAt",
        sortDir: "desc",
      });
      setTasks(result.rows);
      setTotal(result.total);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load tasks",
        "error",
      );
    }
  }, [priority, search, selectedProjectId, showToast, status, type]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 200);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    listTaskProjects().then(
      (rows) => {
        setProjects(rows);
        setSelectedProjectId((current) => current || rows[0]?.id || "");
        setSprintForm((current) =>
          current.projectId ? current : emptySprintForm(rows[0]?.id || ""),
        );
      },
      () => setProjects([]),
    );
    listEmployees({ limit: 500 }).then(
      (result) => setEmployees(result.rows),
      () => setEmployees([]),
    );
    listTaskCustomFields().then(setCustomFields, () => setCustomFields([]));
    listTaskSprints().then(setSprints, () => setSprints([]));
  }, []);

  function openCreate(statusKey: TaskStatus = "todo") {
    if (!selectedProjectId) {
      setIsProjectSettingsOpen(true);
      showToast("Create a project before adding tasks", "error");
      return;
    }
    setForm({ ...EMPTY_TASK, projectId: selectedProjectId, status: statusKey });
    setIsTaskModalOpen(true);
  }

  async function saveTask() {
    if (!form.title.trim()) {
      showToast("Task title is required", "error");
      return;
    }
    if (!form.projectId) {
      showToast("Project is required", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      const created = await createTask(form);
      showToast("Task saved", "success");
      setIsTaskModalOpen(false);
      await load();
      navigate(`/task/${created.taskKey}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not save task",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function quickUpdate(task: Task, patch: Partial<TaskInput>) {
    try {
      const updated = await updateTask(task.id, patch);
      setTasks(
        (current) =>
          current?.map((item) => (item.id === task.id ? updated : item)) ??
          current,
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not update task",
        "error",
      );
    }
  }

  async function saveCustomField() {
    if (!fieldForm.label.trim()) return;
    if (!projectForm.id) {
      showToast("Select a project before adding custom fields", "error");
      return;
    }
    try {
      const field = await createTaskCustomField({
        projectId: projectForm.id,
        label: fieldForm.label,
        type: fieldForm.type,
        options:
          fieldForm.type === "select"
            ? fieldForm.options
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean)
            : [],
      });
      setCustomFields((current) => [...current, field]);
      setFieldForm({ label: "", type: "text", options: "" });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not create custom field",
        "error",
      );
    }
  }

  async function saveProject() {
    if (!projectForm.name.trim() || !projectForm.code.trim()) {
      showToast("Project name and code are required", "error");
      return;
    }
    try {
      const input = {
        name: projectForm.name.trim(),
        code: projectForm.code.trim().toUpperCase(),
        description: projectForm.description.trim(),
      };
      const saved = projectForm.id
        ? await updateTaskProject(projectForm.id, input)
        : await createTaskProject(input);
      setProjects((current) => {
        const exists = current.some((project) => project.id === saved.id);
        return exists
          ? current.map((project) =>
              project.id === saved.id ? saved : project,
            )
          : [...current, saved].sort((a, b) => a.name.localeCompare(b.name));
      });
      setSelectedProjectId(saved.id);
      setProjectForm({ id: "", name: "", code: "", description: "" });
      showToast("Project saved", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not save project",
        "error",
      );
    }
  }

  async function saveSprint() {
    if (!sprintForm.projectId || !sprintForm.name.trim()) {
      showToast("Sprint project and name are required", "error");
      return;
    }
    try {
      const input = {
        projectId: sprintForm.projectId,
        name: sprintForm.name.trim(),
        goal: sprintForm.goal.trim(),
        status: sprintForm.status,
        startDate: sprintForm.startDate || null,
        endDate: sprintForm.endDate || null,
      };
      const saved = sprintForm.id
        ? await updateTaskSprint(sprintForm.id, input)
        : await createTaskSprint(input);
      setSprints((current) => {
        const exists = current.some((sprint) => sprint.id === saved.id);
        return exists
          ? current.map((sprint) => (sprint.id === saved.id ? saved : sprint))
          : [...current, saved].sort((a, b) =>
              a.createdAt.localeCompare(b.createdAt),
            );
      });
      setSprintForm(emptySprintForm(selectedProjectId || saved.projectId));
      showToast("Sprint saved", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not save sprint",
        "error",
      );
    }
  }

  async function confirmSprintDelete() {
    if (!pendingSprintDelete) return;
    setIsDeletingSprint(true);
    try {
      await deleteTaskSprint(pendingSprintDelete.id);
      setSprints((current) =>
        current.filter((sprint) => sprint.id !== pendingSprintDelete.id),
      );
      setTasks(
        (current) =>
          current?.map((task) =>
            task.sprintId === pendingSprintDelete.id
              ? { ...task, sprintId: null }
              : task,
          ) ?? current,
      );
      setPendingSprintDelete(null);
      showToast("Sprint deleted", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not delete sprint",
        "error",
      );
    } finally {
      setIsDeletingSprint(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      await deleteTask(pendingDelete.id);
      setPendingDelete(null);
      showToast("Task deleted", "success");
      await load();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not delete task",
        "error",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  const projectSprints = sprints.filter(
    (sprint) => sprint.projectId === selectedProjectId,
  );
  const filteredTasks = (tasks ?? []).filter((task) => {
    if (assigneeIds.length === 0) return true;
    return task.assigneeIds.some((id) => assigneeIds.includes(id));
  });
  const taskById = useMemo(
    () => new Map(filteredTasks.map((t) => [t.id, t])),
    [filteredTasks],
  );
  const kanbanColumns = useMemo(
    () => toProjectKanbanColumns(filteredTasks, employeeById),
    [employeeById, filteredTasks],
  );
  const sidebarProjects = useMemo(
    () =>
      projects.map((p) => ({
        id: p.id,
        name: p.name,
        starred: Boolean(starredIds[p.id]),
      })),
    [projects, starredIds],
  );
  const hasActiveFilters = Boolean(
    search || status || type || priority || assigneeIds.length > 0,
  );

  return (
    <section className="flex flex-col gap-4" aria-label="Tasks">
      <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] min-h-[calc(100vh-140px)] rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <ProjectSidebarList
          title="Projects"
          projects={sidebarProjects}
          selectedId={selectedProjectId}
          onSelect={(id) => {
            setSelectedProjectId(id);
            setSprintForm(emptySprintForm(id));
          }}
          onCreateProject={() => {
            setProjectForm({ id: "", name: "", code: "", description: "" });
            setIsProjectSettingsOpen(true);
          }}
          onToggleStar={(id) =>
            setStarredIds((prev) => ({ ...prev, [id]: !prev[id] }))
          }
        />

        <div className="flex flex-col gap-3 p-4 min-w-0">
          <PageHeader
            title={selectedProject?.name ?? "Task management"}
            subtitle={
              selectedProject
                ? `${selectedProject.code} · ${total} tasks`
                : `${total} tasks`
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={
                    showFilters || hasActiveFilters ? "secondary" : "outline"
                  }
                  size="sm"
                  onClick={() => setShowFilters((v) => !v)}
                >
                  <Filter size={14} aria-hidden="true" />
                  Filter{hasActiveFilters ? " •" : ""}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (selectedProject) {
                      setProjectForm({
                        id: selectedProject.id,
                        name: selectedProject.name,
                        code: selectedProject.code,
                        description: selectedProject.description,
                      });
                    }
                    setIsProjectSettingsOpen(true);
                  }}
                >
                  <Settings2 size={14} aria-hidden="true" />
                  Settings
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => openCreate()}
                >
                  <Plus size={14} aria-hidden="true" />
                  New task
                </Button>
              </div>
            }
          />

          <Tabs
            items={[
              { id: "kanban", label: "Board" },
              { id: "list", label: "List", badge: total },
              { id: "sprints", label: "Sprints", badge: projectSprints.length },
            ]}
            activeId={viewMode}
            onChange={(id) => setViewMode(id as ViewMode)}
          />

          {(showFilters || hasActiveFilters) && (
            <TaskFilters
              search={search}
              status={status}
              type={type}
              priority={priority}
              assigneeIds={assigneeIds}
              employees={employees}
              onSearch={setSearch}
              onStatus={setStatus}
              onType={setType}
              onPriority={setPriority}
              onAssignees={setAssigneeIds}
              onClear={() => {
                setSearch("");
                setStatus("");
                setType("");
                setPriority("");
                setAssigneeIds([]);
              }}
            />
          )}

          {!selectedProject ? (
            <EmptyState
              title="No project selected"
              description="Create a project from the sidebar to start organizing tasks."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setProjectForm({
                      id: "",
                      name: "",
                      code: "",
                      description: "",
                    });
                    setIsProjectSettingsOpen(true);
                  }}
                >
                  <Plus size={14} aria-hidden="true" />
                  New project
                </Button>
              }
            />
          ) : viewMode === "sprints" ? (
            <SprintPage
              projects={projects}
              selectedProjectId={selectedProjectId}
              sprints={sprints}
              form={sprintForm}
              onForm={setSprintForm}
              onSave={() => void saveSprint()}
              onEdit={(sprint) => setSprintForm(sprintToForm(sprint))}
              onDelete={setPendingSprintDelete}
              onBack={() => setViewMode("kanban")}
            />
          ) : viewMode === "kanban" ? (
            <ProjectKanbanBoard
              columns={kanbanColumns}
              onCardClick={(card) => {
                const match = taskById.get(card.id);
                if (match) navigate(`/task/${match.taskKey}`);
              }}
              onAddCard={(colId) => openCreate(colId as TaskStatus)}
              onMoveTask={(taskId, toStatus) => {
                const match = taskById.get(taskId);
                if (match && match.status !== toStatus) {
                  void quickUpdate(match, { status: toStatus as TaskStatus });
                }
              }}
            />
          ) : (
            <SprintGroupedTaskList
              tasks={filteredTasks}
              sprints={projectSprints}
              employeeById={employeeById}
              onOpen={(task) => navigate(`/task/${task.taskKey}`)}
              onMove={(task, patch) => void quickUpdate(task, patch)}
            />
          )}
        </div>
      </div>

      <TaskModal
        isOpen={isTaskModalOpen}
        form={form}
        projects={projects}
        sprints={sprints}
        employees={employees}
        customFields={customFields}
        isSubmitting={isSubmitting}
        onClose={() => setIsTaskModalOpen(false)}
        onForm={setForm}
        onSave={() => void saveTask()}
      />

      <ProjectSettingsModal
        isOpen={isProjectSettingsOpen}
        projects={projects}
        form={projectForm}
        customFields={customFields}
        fieldForm={fieldForm}
        onClose={() => setIsProjectSettingsOpen(false)}
        onForm={setProjectForm}
        onFieldForm={setFieldForm}
        onEdit={(project) =>
          setProjectForm({
            id: project.id,
            name: project.name,
            code: project.code,
            description: project.description,
          })
        }
        onSave={() => void saveProject()}
        onSaveCustomField={() => void saveCustomField()}
      />

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title="Delete task?"
        message={
          pendingDelete
            ? `Delete ${pendingDelete.taskKey}? This cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        danger
        isConfirming={isDeleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        isOpen={pendingSprintDelete !== null}
        title="Delete sprint?"
        message={
          pendingSprintDelete
            ? `Delete ${pendingSprintDelete.name}? Tasks will move back to the backlog.`
            : ""
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        danger
        isConfirming={isDeletingSprint}
        onConfirm={() => void confirmSprintDelete()}
        onCancel={() => setPendingSprintDelete(null)}
      />
    </section>
  );
}
