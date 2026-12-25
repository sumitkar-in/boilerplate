import type { TaskPriority, TaskStatus } from '@boilerplate/contracts';
import { apiFetch } from '../../../core/api-client';

export type Task = {
  id: string;
  taskKey: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
};

export type TaskDetail = Task & {
  comments: Array<{ id: string; authorName: string | null; body: string }>;
};

export type TaskProject = { id: string; name: string; archivedAt: string | null };

export const PAGE_SIZE = 30;

export const listTasks = (mine: boolean, offset: number) =>
  apiFetch<{ rows: Task[]; total: number }>(
    `/tasks?limit=${PAGE_SIZE}&offset=${offset}${mine ? '&mine=true' : ''}`,
  );
export const getTask = (key: string) => apiFetch<TaskDetail>(`/tasks/by-key/${encodeURIComponent(key)}`);
export const listProjects = () => apiFetch<TaskProject[]>('/tasks/projects');
export const createTask = (projectId: string, title: string, description: string) =>
  apiFetch<Task>('/tasks', { method: 'POST', body: { projectId, title, description } });
export const updateStatus = (id: string, status: TaskStatus) =>
  apiFetch<Task>(`/tasks/${id}`, { method: 'PATCH', body: { status } });
export const addComment = (id: string, body: string) =>
  apiFetch(`/tasks/${id}/comments`, { method: 'POST', body: { body } });

export type TaskStatusRow = { key: string; name: string };
export const listStatuses = (projectId: string) =>
  apiFetch<TaskStatusRow[]>(`/tasks/statuses?projectId=${projectId}`);
