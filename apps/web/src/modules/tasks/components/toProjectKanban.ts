import type {
  ProjectKanbanColumn,
  ProjectTaskCardData,
  ProjectTaskPriority,
  StatusTone,
} from '@boilerplate/ui-common';
import type { Employee } from '../../employees/api';
import type { Task, TaskPriority, TaskStatus } from '../api';
import { STATUSES } from './taskOptions';

const STATUS_TONE: Record<TaskStatus, StatusTone> = {
  backlog: 'neutral',
  todo: 'info',
  in_progress: 'warning',
  review: 'info',
  done: 'success',
};

function mapPriority(priority: TaskPriority): ProjectTaskPriority {
  if (priority === 'high' || priority === 'urgent') return 'high';
  if (priority === 'low' || priority === 'lowest') return 'low';
  return 'medium';
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDueDate(dueDate: string | null): string | undefined {
  if (!dueDate) return undefined;
  const d = new Date(dueDate);
  if (Number.isNaN(d.getTime())) return undefined;
  return `Due ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

export function toProjectKanbanColumns(
  tasks: Task[],
  employeeById: Map<string, Employee>,
): ProjectKanbanColumn[] {
  return STATUSES.map((col) => ({
    id: col.key,
    title: col.label,
    tone: STATUS_TONE[col.key],
    tasks: tasks
      .filter((t) => t.status === col.key)
      .map((t): ProjectTaskCardData => ({
        id: t.id,
        title: `${t.taskKey} · ${t.title}`,
        priority: mapPriority(t.priority),
        dateRange: formatDueDate(t.dueDate),
        assignees: t.assigneeIds
          .map((id) => employeeById.get(id))
          .filter((emp): emp is Employee => Boolean(emp))
          .map((emp) => ({
            id: emp.id,
            name: emp.name,
            initials: initialsFor(emp.name),
          })),
      })),
  }));
}
