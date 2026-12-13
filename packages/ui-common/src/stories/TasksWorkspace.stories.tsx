import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Filter, Plus } from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  PageHeader,
  ProjectKanbanBoard,
  ProjectSidebarList,
  ProjectTaskCard,
  SchemaFormModal,
  TaskFormModal,
  type ProjectKanbanColumn,
  type ProjectSidebarItem,
  type ProjectTaskCardData,
  type ProjectTaskPriority,
  type TaskFormData,
} from '../index';

const meta: Meta = { title: 'Modules/Tasks/Project Workspace' };
export default meta;
type Story = StoryObj;

const SAMPLE_PROJECTS: ProjectSidebarItem[] = [
  { id: 'p-1', name: 'Dribbble Shot', icon: '🏀', starred: false },
  { id: 'p-2', name: 'Case Study Project', icon: '🦁', starred: true },
];

const SAMPLE_ASSIGNEES = [
  { id: 'u-1', name: 'Aarav Mehta', initials: 'AM' },
  { id: 'u-2', name: 'Priya Nair', initials: 'PN' },
  { id: 'u-3', name: 'Rohan Kapoor', initials: 'RK' },
];

const SAMPLE_COLUMNS: ProjectKanbanColumn[] = [
  {
    id: 'planning',
    title: 'Planning',
    tone: 'info',
    tasks: [
      {
        id: 't-1',
        priority: 'low',
        title: 'Get started on the Case Study Project AI Dashboard. Draft initial component specs.',
        commentCount: 3,
        dateRange: 'Jun 26 → Jul 23',
        assignees: SAMPLE_ASSIGNEES,
      },
      {
        id: 't-2',
        priority: 'medium',
        title: 'Research AI dashboards & gather case studies.',
        commentCount: 6,
        dateRange: 'Jun 20 → Jul 24',
        assignees: SAMPLE_ASSIGNEES,
      },
    ],
  },
  {
    id: 'in_progress',
    title: 'In Progress',
    tone: 'warning',
    tasks: [
      {
        id: 't-3',
        priority: 'high',
        title: 'Data gathered — start drafting the case study flow and interactive charts.',
        commentCount: 4,
        dateRange: 'Jun 10 → Jul 26',
        assignees: SAMPLE_ASSIGNEES,
      },
    ],
  },
  {
    id: 'done',
    title: 'Done',
    tone: 'success',
    tasks: [
      {
        id: 't-4',
        priority: 'high',
        title: 'The case study report is finalized and ready for presentation.',
        commentCount: 6,
        dateRange: 'Jun 26 → Jul 23',
        assignees: SAMPLE_ASSIGNEES,
      },
    ],
  },
  {
    id: 'backlog',
    title: 'Backlog',
    tone: 'neutral',
    tasks: [
      {
        id: 't-5',
        priority: 'medium',
        title: 'Continue monitoring dashboard performance metrics.',
        commentCount: 7,
        dateRange: 'Jun 26 → Jul 23',
        assignees: SAMPLE_ASSIGNEES,
      },
    ],
  },
];

const SidebarDemo: React.FC = () => {
  const [projects, setProjects] = useState(SAMPLE_PROJECTS);
  const [selected, setSelected] = useState('p-2');
  return (
    <div className="h-[360px] w-60 border border-[var(--border)] rounded-lg overflow-hidden">
      <ProjectSidebarList
        projects={projects}
        selectedId={selected}
        onSelect={setSelected}
        onCreateProject={() => undefined}
        onToggleStar={(id) =>
          setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, starred: !p.starred } : p)))
        }
      />
    </div>
  );
};

export const SidebarList: Story = {
  render: () => <SidebarDemo />,
};

export const TaskCard: Story = {
  render: () => (
    <div className="w-72 p-4">
      <ProjectTaskCard task={SAMPLE_COLUMNS[0].tasks[0]} onClick={() => undefined} />
    </div>
  ),
};

const KanbanBoardDemo: React.FC = () => {
  const [cols, setCols] = useState(SAMPLE_COLUMNS);
  return (
    <div className="p-4">
      <ProjectKanbanBoard
        columns={cols}
        onCardClick={() => undefined}
        onAddCard={() => undefined}
        onMoveTask={(taskId, toColId) => {
          setCols((prev) => {
            const moved = prev.flatMap((c) => c.tasks).find((t) => t.id === taskId);
            if (!moved) return prev;
            return prev.map((col) => {
              const without = col.tasks.filter((t) => t.id !== taskId);
              return col.id === toColId ? { ...col, tasks: [...without, moved] } : { ...col, tasks: without };
            });
          });
        }}
      />
    </div>
  );
};

export const KanbanBoard: Story = {
  render: () => <KanbanBoardDemo />,
};

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const TYPE_OPTIONS = [
  { value: 'task', label: 'Task' },
  { value: 'bug', label: 'Bug' },
  { value: 'feature', label: 'Feature' },
];

const MEMBER_OPTIONS = SAMPLE_ASSIGNEES.map((a) => ({
  id: a.id,
  label: a.name,
  meta: a.initials,
}));

const createEmptyTaskForm = (projectId: string, status = 'planning'): TaskFormData => ({
  title: '',
  description: '',
  projectId,
  sprintId: null,
  type: 'task',
  status,
  priority: 'medium',
  assigneeIds: ['u-1'],
  primaryAssigneeId: 'u-1',
  watcherIds: [],
  labels: [],
  dueDate: null,
});

const FullProjectWorkspaceDemo: React.FC = () => {
  const [projects, setProjects] = useState(SAMPLE_PROJECTS);
  const [selected, setSelected] = useState('p-2');
  const [columns, setColumns] = useState<ProjectKanbanColumn[]>(SAMPLE_COLUMNS);
  const [showFilter, setShowFilter] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<'all' | ProjectTaskPriority>('all');
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskForm, setTaskForm] = useState<TaskFormData>(() => createEmptyTaskForm('p-2'));
  const [projectModalOpen, setProjectModalOpen] = useState(false);

  const activeProject = projects.find((p) => p.id === selected) ?? projects[0];
  const statusOptions = columns.map((c) => ({ value: c.id, label: c.title }));
  const projectOptions = projects.map((p) => ({
    value: p.id,
    label: `${p.icon ?? ''} ${p.name}`.trim(),
  }));

  const visibleColumns =
    priorityFilter === 'all'
      ? columns
      : columns.map((col) => ({
          ...col,
          tasks: col.tasks.filter((t) => t.priority === priorityFilter),
        }));

  function openNewTask(columnId = 'planning') {
    setEditingTaskId(null);
    setTaskForm(createEmptyTaskForm(activeProject.id, columnId));
    setTaskModalOpen(true);
  }

  function openEditTask(task: ProjectTaskCardData) {
    const col = columns.find((c) => c.tasks.some((t) => t.id === task.id));
    setEditingTaskId(task.id);
    setTaskForm({
      ...createEmptyTaskForm(activeProject.id, col?.id ?? 'planning'),
      title: task.title,
      priority: task.priority,
      assigneeIds: task.assignees?.map((a) => a.id) ?? ['u-1'],
      primaryAssigneeId: task.assignees?.[0]?.id ?? null,
    });
    setTaskModalOpen(true);
  }

  function handleSaveTask() {
    if (!taskForm.title.trim()) return;
    const targetColId = taskForm.status ?? 'planning';
    const priority = (taskForm.priority as ProjectTaskPriority) ?? 'medium';
    const assignees = SAMPLE_ASSIGNEES.filter((a) => taskForm.assigneeIds?.includes(a.id));
    const dateRange = taskForm.dueDate
      ? `Due ${taskForm.dueDate.slice(0, 10)}`
      : 'Jun 26 → Jul 23';

    setColumns((prev) => {
      const existing = prev.flatMap((c) => c.tasks).find((t) => t.id === editingTaskId);
      const nextTask: ProjectTaskCardData = {
        id: editingTaskId ?? `t-${Date.now()}`,
        title: taskForm.title.trim(),
        priority,
        commentCount: existing?.commentCount ?? 0,
        dateRange: existing?.dateRange && !taskForm.dueDate ? existing.dateRange : dateRange,
        assignees: assignees.length > 0 ? assignees : [SAMPLE_ASSIGNEES[0]],
      };
      return prev.map((col) => {
        const without = col.tasks.filter((t) => t.id !== nextTask.id);
        return col.id === targetColId ? { ...col, tasks: [...without, nextTask] } : { ...col, tasks: without };
      });
    });
    setTaskModalOpen(false);
  }

  return (
    <div className="grid grid-cols-[220px_minmax(0,1fr)] min-h-[540px] rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <ProjectSidebarList
        projects={projects}
        selectedId={selected}
        onSelect={setSelected}
        onCreateProject={() => setProjectModalOpen(true)}
        onToggleStar={(id) =>
          setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, starred: !p.starred } : p)))
        }
      />
      <div className="flex flex-col gap-3 p-4 min-w-0">
        <Breadcrumbs
          items={[
            { label: 'Workspace', onClick: () => undefined },
            { label: 'Projects', onClick: () => undefined },
            { label: `${activeProject.icon ?? ''} ${activeProject.name}`.trim() },
          ]}
        />
        <PageHeader
          title={`${activeProject.icon ?? ''} ${activeProject.name}`.trim()}
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant={showFilter ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => setShowFilter((v) => !v)}
              >
                <Filter size={14} aria-hidden="true" />
                Filter
              </Button>
              <Button variant="primary" size="sm" onClick={() => openNewTask('planning')}>
                <Plus size={14} aria-hidden="true" />
                New card
              </Button>
            </div>
          }
        />
        {showFilter && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-xs">
            <span className="font-medium text-[var(--text-muted)]">Priority:</span>
            {(['all', 'low', 'medium', 'high'] as const).map((p) => (
              <Button
                key={p}
                size="sm"
                variant={priorityFilter === p ? 'primary' : 'ghost'}
                onClick={() => setPriorityFilter(p)}
              >
                {p === 'all' ? 'All' : p[0].toUpperCase() + p.slice(1)}
              </Button>
            ))}
          </div>
        )}
        <ProjectKanbanBoard
          columns={visibleColumns}
          onCardClick={openEditTask}
          onAddCard={(colId) => openNewTask(colId)}
          onMoveTask={(taskId, toColId) => {
            setColumns((prev) => {
              const moved = prev.flatMap((c) => c.tasks).find((t) => t.id === taskId);
              if (!moved) return prev;
              return prev.map((col) => {
                const without = col.tasks.filter((t) => t.id !== taskId);
                return col.id === toColId
                  ? { ...col, tasks: [...without, moved] }
                  : { ...col, tasks: without };
              });
            });
          }}
        />
      </div>

      <TaskFormModal
        isOpen={taskModalOpen}
        title={editingTaskId ? 'Edit task' : 'Create task'}
        form={taskForm}
        projectOptions={projectOptions}
        sprintOptions={[
          { value: 's-1', label: 'Sprint 14' },
          { value: 's-2', label: 'Sprint 15' },
        ]}
        typeOptions={TYPE_OPTIONS}
        statusOptions={statusOptions}
        priorityOptions={PRIORITY_OPTIONS}
        memberOptions={MEMBER_OPTIONS}
        dueDateValue={taskForm.dueDate ?? ''}
        onClose={() => setTaskModalOpen(false)}
        onFormChange={setTaskForm}
        onSave={handleSaveTask}
      />

      <SchemaFormModal
        isOpen={projectModalOpen}
        title="New project"
        columns={1}
        fields={[
          { key: 'name', label: 'Project name', required: true, placeholder: 'Q1 Launch' },
          { key: 'icon', label: 'Emoji icon', maxLength: 4, placeholder: '🚀' },
        ]}
        initial={{ name: '', icon: '🚀' }}
        isSubmitting={false}
        saveLabel="Create project"
        onClose={() => setProjectModalOpen(false)}
        onSubmit={(values) => {
          const name = String(values.name ?? '').trim();
          if (!name) return;
          const id = `p-${Date.now()}`;
          setProjects((prev) => [
            ...prev,
            { id, name, icon: String(values.icon ?? '📁').trim() || '📁', starred: false },
          ]);
          setSelected(id);
          setProjectModalOpen(false);
        }}
      />
    </div>
  );
};

export const FullProjectBoard: Story = {
  render: () => <FullProjectWorkspaceDemo />,
};
