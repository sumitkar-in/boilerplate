import type { TaskPriority, TaskStatus, TaskType } from '@boilerplate/contracts';
import { apiFetch } from '../../../core/api-client';

export type Task = {
  id: string;
  taskKey: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  type: TaskType;
  startDate: string | null;
  dueDate: string | null;
};

export type TaskDetail = Task & {
  access: "view" | "comment" | "edit" | "manage";
  statusName: string;
  pendingApproval?: { requestId: string; toStatus: string; canDecide: boolean };
  checklist: Array<{ id: string; title: string; done: boolean }>;
  comments: Array<{
    id: string;
    authorName: string | null;
    body: string;
    parentId: string | null;
    reactions: { kind: string; count: number; mine: boolean }[];
  }>;
};

export type TaskProject = { id: string; name: string; archivedAt: string | null };

export const PAGE_SIZE = 30;

export const listTasks = (mine: boolean, offset: number) =>
  apiFetch<{ rows: Task[]; total: number }>(
    `/tasks?limit=${PAGE_SIZE}&offset=${offset}${mine ? '&mine=true' : ''}`,
  );
export const getTask = (key: string) => apiFetch<TaskDetail>(`/tasks/by-key/${encodeURIComponent(key)}`);
export const listProjects = () => apiFetch<TaskProject[]>('/tasks/projects');
export const createTask = (input: {
  projectId: string;
  title: string;
  description: string;
  type: TaskType;
  startDate?: string;
  dueDate?: string;
}) => apiFetch<Task>('/tasks', { method: 'POST', body: input });
export const updateStatus = (id: string, status: TaskStatus) =>
  apiFetch<Task>(`/tasks/${id}`, { method: 'PATCH', body: { status } });
export const addComment = (id: string, body: string, parentId?: string) =>
  apiFetch(`/tasks/${id}/comments`, { method: 'POST', body: { body, parentId } });
export const setReaction = (id: string, commentId: string, kind: string, on: boolean) =>
  apiFetch(`/tasks/${id}/comments/${commentId}/reactions/${kind}`, { method: on ? 'PUT' : 'DELETE' });

export type TaskStatusRow = { key: string; name: string };
export const listStatuses = (projectId: string) =>
  apiFetch<TaskStatusRow[]>(`/tasks/statuses?projectId=${projectId}`);
export const setChecklistItem = (taskId: string, id: string, done: boolean) =>
  apiFetch(`/tasks/${taskId}/checklist/${id}`, { method: 'PATCH', body: { done } });

export const decideApproval = (requestId: string, decision: 'approve' | 'reject') =>
  apiFetch(`/approvals/requests/${requestId}/${decision}`, { method: 'POST', body: {} });

export const getTimer = () =>
  apiFetch<{ timer: { taskId: string; taskKey: string; startedAt: string } | null }>('/tasks/timer');
export const startTimer = (taskId: string) => apiFetch(`/tasks/${taskId}/timer`, { method: 'POST', body: {} });
export const stopTimer = (spentOn: string) => apiFetch('/tasks/timer/stop', { method: 'POST', body: { spentOn } });
