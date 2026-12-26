import type {
  TaskForm,
  TaskFormQuestion,
  TaskFormView,
} from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";

export type FormInput = {
  name: string;
  intro?: string;
  questions: TaskFormQuestion[];
  enabled?: boolean;
};
export type FormAnswers = {
  title: string;
  details?: string;
  answers: string[];
  name?: string;
  email?: string;
};

const post = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "POST", body });
const remove = (path: string) => apiFetch<unknown>(path, { method: "DELETE" });
const open = (tenant: string, action: "view" | "submit") =>
  `/public/task-forms/${encodeURIComponent(tenant)}/${action}`;

export const listOpenForms = () =>
  apiFetch<{ id: string; name: string }[]>("/tasks/forms");
export const getForm = (id: string) =>
  apiFetch<TaskFormView>(`/tasks/forms/${id}`);
export const submitForm = (id: string, input: FormAnswers) =>
  post<unknown>(`/tasks/forms/${id}/submit`, input);
export const listProjectForms = (projectId: string) =>
  apiFetch<TaskForm[]>(`/tasks/projects/${projectId}/forms`);
export const createForm = (projectId: string, input: FormInput) =>
  post<TaskForm>(`/tasks/projects/${projectId}/forms`, input);
export const updateForm = (id: string, input: FormInput) =>
  apiFetch<TaskForm>(`/tasks/forms/${id}`, { method: "PUT", body: input });
export const removeForm = (id: string) => remove(`/tasks/forms/${id}`);
export const publishForm = (id: string) =>
  post<{ path: string }>(`/tasks/forms/${id}/link`);
export const unpublishForm = (id: string) => remove(`/tasks/forms/${id}/link`);

export const getPublicForm = (tenant: string, token: string) =>
  apiFetch<TaskFormView>(open(tenant, "view"), {
    method: "POST",
    skipAuth: true,
    body: { token },
  });
export const submitPublicForm = (
  tenant: string,
  token: string,
  input: FormAnswers,
) =>
  apiFetch<unknown>(open(tenant, "submit"), {
    method: "POST",
    skipAuth: true,
    body: { ...input, token },
  });
