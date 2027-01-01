import type { TaskSla } from "@boilerplate/contracts";
import type { TaskRequest, TaskRequestStatus } from "@boilerplate/contracts";
import type {
  TaskExportFormat,
  TaskExportSchedule,
  TaskRepeatFrequency,
} from "@boilerplate/contracts";
import type { TaskKeyResult } from "@boilerplate/contracts";
import type { TaskHints } from "@boilerplate/contracts";
import type { TaskDocumentLink } from "@boilerplate/contracts";
import type { TaskWorkload } from "@boilerplate/contracts";
import type { TaskBaseline, TaskPlan } from "@boilerplate/contracts";
import type { TaskPortfolio } from "@boilerplate/contracts";
import type {
  TaskProjectHealth,
  TaskProjectUpdates,
} from "@boilerplate/contracts";
import type { TaskProjectReport } from "@boilerplate/contracts";
import type {
  TaskTimesheet,
  TaskTimesheetWeek,
} from "@boilerplate/contracts";
import type {
  TaskRuleAction,
  TaskRuleConditions,
  TaskRuleTrigger,
} from "@boilerplate/contracts";
import type { TaskLinkType, TaskStatus } from "@boilerplate/contracts";
import { buildQueryString } from "@boilerplate/ui-common";
import { apiDownload, apiFetch } from "../../../core/api-client";
import type {
  BurndownPoint,
  CsvJob,
  Task,
  TaskCustomField,
  TaskDetail,
  TaskInput,
  TaskListParams,
  TaskGrouping,
  TaskProject,
  TaskRecurrence,
  RoadmapItem,
  ScheduleItem,
  TaskTemplate,
  TaskProjectPerson,
  TaskSprint,
  TaskStatusRow,
} from "./types";

export * from "./types";

const post = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "POST", body });
const patch = <T>(path: string, body: unknown) =>
  apiFetch<T>(path, { method: "PATCH", body });
const put = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "PUT", body });
const remove = (path: string) => apiFetch<unknown>(path, { method: "DELETE" });

export const listTasks = (params: TaskListParams) =>
  apiFetch<{ rows: Task[]; total: number }>(
    `/tasks${buildQueryString(params)}`,
  );
export const getTaskByKey = (key: string) =>
  apiFetch<TaskDetail>(`/tasks/by-key/${encodeURIComponent(key)}`);
export const createTask = (input: TaskInput) => post<Task>("/tasks", input);
export const updateTask = (id: string, input: TaskInput) =>
  patch<Task>(`/tasks/${id}`, input);
export const deleteTask = (id: string) => remove(`/tasks/${id}`);
export const moveTask = (
  id: string,
  input: { status: TaskStatus; afterId?: string; beforeId?: string },
) => put<Task & { pendingApproval?: string }>(`/tasks/${id}/position`, input);
export const bulkUpdateTasks = (ids: string[], input: TaskInput) =>
  patch<{ updated: number; waiting: number }>("/tasks/bulk", {
    ids,
    ...input,
  });
export const decideApproval = (
  requestId: string,
  decision: "approve" | "reject",
) => post<unknown>(`/approvals/requests/${requestId}/${decision}`, {});
export const bulkDeleteTasks = (ids: string[]) =>
  post<unknown>("/tasks/bulk-delete", { ids });

export const listProjects = () => apiFetch<TaskProject[]>("/tasks/projects");
export const saveProject = (
  id: string | null,
  input: {
    name: string;
    code: string;
    description: string;
    visibility: TaskProject["visibility"];
    folder: string;
  },
) =>
  id
    ? patch<TaskProject>(`/tasks/projects/${id}`, input)
    : post<TaskProject>("/tasks/projects", input);
export const setProjectArchived = (id: string, archived: boolean) =>
  archived
    ? put(`/tasks/projects/${id}/archive`)
    : remove(`/tasks/projects/${id}/archive`);
export const setProjectStarred = (id: string, starred: boolean) =>
  starred
    ? put(`/tasks/projects/${id}/star`)
    : remove(`/tasks/projects/${id}/star`);
export const deleteProject = (id: string) => remove(`/tasks/projects/${id}`);

export const listSprints = () => apiFetch<TaskSprint[]>("/tasks/sprints");
export const saveSprint = (
  id: string | null,
  input: Omit<TaskSprint, "id" | "projectId"> & { projectId?: string },
) =>
  id
    ? patch<TaskSprint>(`/tasks/sprints/${id}`, input)
    : post<TaskSprint>("/tasks/sprints", input);
export const closeSprint = (id: string, carryOverSprintId: string | null) =>
  post<unknown>(`/tasks/sprints/${id}/close`, { carryOverSprintId });
export const deleteSprint = (id: string) => remove(`/tasks/sprints/${id}`);
export const getBurndown = (id: string) =>
  apiFetch<BurndownPoint[]>(`/tasks/sprints/${id}/burndown`);

export const listFields = () =>
  apiFetch<TaskCustomField[]>("/tasks/custom-fields");
export const saveField = (
  id: string | null,
  projectId: string,
  input: { label: string; type: TaskCustomField["type"]; options: string[] },
) =>
  id
    ? patch<TaskCustomField>(`/tasks/custom-fields/${id}`, input)
    : post<TaskCustomField>("/tasks/custom-fields", { ...input, projectId });
export const deleteField = (id: string) => remove(`/tasks/custom-fields/${id}`);

export const addComment = (
  id: string,
  body: string,
  mentionIds: string[],
  parentId?: string,
) => post(`/tasks/${id}/comments`, { body, mentionIds, parentId });
export const setReaction = (
  id: string,
  commentId: string,
  kind: string,
  on: boolean,
) =>
  apiFetch<unknown>(`/tasks/${id}/comments/${commentId}/reactions/${kind}`, {
    method: on ? "PUT" : "DELETE",
  });
export const updateComment = (id: string, commentId: string, body: string) =>
  patch(`/tasks/${id}/comments/${commentId}`, { body });
export const deleteComment = (id: string, commentId: string) =>
  remove(`/tasks/${id}/comments/${commentId}`);
export const addLink = (
  id: string,
  targetTaskId: string,
  type: TaskLinkType,
) => post(`/tasks/${id}/links`, { targetTaskId, type });
export const deleteLink = (id: string, linkId: string) =>
  remove(`/tasks/${id}/links/${linkId}`);
export const addTimeLog = (
  id: string,
  input: {
    minutes: number;
    note: string;
    spentOn: string;
    billable: boolean;
  },
) => post(`/tasks/${id}/time-logs`, input);
export const deleteTimeLog = (id: string, logId: string) =>
  remove(`/tasks/${id}/time-logs/${logId}`);
export const addAttachment = (id: string, file: File) => {
  const form = new FormData();
  form.append("file", file);
  return post(`/tasks/${id}/attachments`, form);
};
export const downloadAttachment = (id: string, attachmentId: string) =>
  apiDownload(`/tasks/${id}/attachments/${attachmentId}`);
export const deleteAttachment = (id: string, attachmentId: string) =>
  remove(`/tasks/${id}/attachments/${attachmentId}`);

export const startExport = (projectId: string, format: "csv" | "json") =>
  post<{ jobId: string }>(
    `/tasks/export${buildQueryString({ projectId, format })}`,
  );
export const startImport = (projectId: string, csv: string) =>
  post<{ jobId: string }>("/tasks/import", { projectId, csv });
export const getCsvJob = (jobId: string) =>
  apiFetch<CsvJob>(`/tasks/csv-jobs/${jobId}`);
export const downloadExport = (jobId: string) =>
  apiDownload(`/tasks/csv-jobs/${jobId}/download`);

export const listStatuses = (projectId: string) =>
  apiFetch<TaskStatusRow[]>(`/tasks/statuses?projectId=${projectId}`);
export const addStatus = (input: {
  projectId: string;
  name: string;
  category: TaskStatusRow["category"];
}) => post<TaskStatusRow>("/tasks/statuses", input);
export const changeStatus = (
  id: string,
  input: Partial<Omit<TaskStatusRow, "id" | "key">>,
) => patch<TaskStatusRow>(`/tasks/statuses/${id}`, input);
export const removeStatus = (id: string, moveTo?: string) =>
  apiFetch<{ moved: number; rulesOff: number }>(
    `/tasks/statuses/${id}${moveTo ? `?moveTo=${moveTo}` : ""}`,
    { method: "DELETE" },
  );

export const listProjectPeople = (projectId: string) =>
  apiFetch<TaskProjectPerson[]>(`/tasks/projects/${projectId}/members`);
export const setProjectMember = (
  projectId: string,
  userId: string,
  role: NonNullable<TaskProjectPerson["role"]>,
) => put(`/tasks/projects/${projectId}/members`, { userId, role });
export const removeProjectMember = (projectId: string, userId: string) =>
  remove(`/tasks/projects/${projectId}/members/${userId}`);

export type TaskReminder = { id: string; remindAt: string };
export const listReminders = (taskId: string) =>
  apiFetch<TaskReminder[]>(`/tasks/${taskId}/reminders`);
export const addReminder = (taskId: string, remindAt: string) =>
  post<TaskReminder>(`/tasks/${taskId}/reminders`, { remindAt });
export const removeReminder = (taskId: string, id: string) =>
  remove(`/tasks/${taskId}/reminders/${id}`);

export const cloneTask = (id: string) => post<Task>(`/tasks/${id}/clone`, {});
export const setTaskArchived = (id: string, archived: boolean) =>
  post<Task>(`/tasks/${id}/${archived ? "archive" : "restore"}`, {});
export const addChecklistItem = (taskId: string, title: string) =>
  post(`/tasks/${taskId}/checklist`, { title });
export const setChecklistItem = (taskId: string, id: string, done: boolean) =>
  patch(`/tasks/${taskId}/checklist/${id}`, { done });
export const removeChecklistItem = (taskId: string, id: string) =>
  remove(`/tasks/${taskId}/checklist/${id}`);

export const listGroupings = (projectId: string) =>
  apiFetch<TaskGrouping[]>(`/tasks/groupings?projectId=${projectId}`);
export const createGrouping = (input: {
  projectId: string;
  kind: TaskGrouping["kind"];
  name: string;
  dueDate?: string;
}) => post<TaskGrouping>("/tasks/groupings", input);
export const updateGrouping = (id: string, input: { done?: boolean }) =>
  patch<TaskGrouping>(`/tasks/groupings/${id}`, input);
export const removeGrouping = (id: string) => remove(`/tasks/groupings/${id}`);

export const listTemplates = () => apiFetch<TaskTemplate[]>("/tasks/templates");
export const saveTaskTemplate = (taskId: string, name: string) =>
  post<TaskTemplate>(`/tasks/${taskId}/template`, { name });
export const saveProjectTemplate = (projectId: string, name: string) =>
  post<TaskTemplate>(`/tasks/projects/${projectId}/template`, { name });
export const createTaskFromTemplate = (id: string, projectId: string) =>
  post<Task>(`/tasks/templates/${id}/task`, { projectId });
export const createProjectFromTemplate = (
  id: string,
  input: { name: string; code: string },
) => post<TaskProject>(`/tasks/templates/${id}/project`, input);
export const removeTemplate = (id: string) => remove(`/tasks/templates/${id}`);
export const listRecurrences = (projectId: string) =>
  apiFetch<TaskRecurrence[]>(`/tasks/recurrences?projectId=${projectId}`);
export const createRecurrence = (
  taskId: string,
  input: { frequency: string; every: number; startOn: string },
) => post<TaskRecurrence>(`/tasks/${taskId}/recurrence`, input);
export const setRecurrenceActive = (id: string, active: boolean) =>
  patch(`/tasks/recurrences/${id}`, { active });
export const removeRecurrence = (id: string) =>
  remove(`/tasks/recurrences/${id}`);

export const getSchedule = (params: {
  projectId: string;
  from: string;
  to: string;
}) =>
  apiFetch<{ rows: ScheduleItem[]; truncated: boolean }>(
    `/tasks/schedule${buildQueryString(params)}`,
  );
export const getRoadmap = () => apiFetch<RoadmapItem[]>("/tasks/roadmap");

export type TaskAccess = {
  restricted: boolean;
  people: Array<{
    userId: string;
    name: string | null;
    email: string;
    listed: boolean;
  }>;
};
export const getTaskAccess = (id: string) =>
  apiFetch<TaskAccess>(`/tasks/${id}/access`);
export const setTaskAccess = (
  id: string,
  input: { restricted: boolean; userIds: string[] },
) => put(`/tasks/${id}/access`, input);

export type TaskProjectGroup = {
  groupId: string;
  name: string;
  role: TaskProjectPerson["role"];
};
export const listProjectGroups = (projectId: string) =>
  apiFetch<TaskProjectGroup[]>(`/tasks/projects/${projectId}/groups`);
export const setProjectGroup = (
  projectId: string,
  groupId: string,
  role: NonNullable<TaskProjectPerson["role"]>,
) => put(`/tasks/projects/${projectId}/groups`, { groupId, role });
export const removeProjectGroup = (projectId: string, groupId: string) =>
  apiFetch(`/tasks/projects/${projectId}/groups/${groupId}`, {
    method: "DELETE",
  });

export type TaskShare = { projectId: string; name: string };
export const listTaskShares = (id: string) =>
  apiFetch<TaskShare[]>(`/tasks/${id}/projects`);
export const addTaskShare = (id: string, projectId: string) =>
  apiFetch(`/tasks/${id}/projects/${projectId}`, { method: "PUT" });
export const removeTaskShare = (id: string, projectId: string) =>
  apiFetch(`/tasks/${id}/projects/${projectId}`, { method: "DELETE" });
export const listShownTasks = (projectId: string) =>
  apiFetch<Array<Task & { statusName: string | null }>>(
    `/tasks/projects/${projectId}/shown`,
  );

export interface TaskRuleInput {
  name: string;
  trigger: TaskRuleTrigger;
  triggerStatus?: string;
  triggerHours?: number;
  conditions: TaskRuleConditions;
  actions: TaskRuleAction[];
  enabled: boolean;
}
export interface TaskRule extends Omit<
  TaskRuleInput,
  "triggerStatus" | "triggerHours"
> {
  id: string;
  triggerStatus: string | null;
  triggerHours: number | null;
}
export interface TaskRuleRun {
  id: string;
  taskKey: string;
  outcome: "done" | "refused" | "skipped";
  detail: string | null;
  createdAt: string;
}
export const listRules = (projectId: string) =>
  apiFetch<TaskRule[]>(`/tasks/projects/${projectId}/rules`);
export const saveRule = (
  projectId: string,
  id: string | undefined,
  input: TaskRuleInput,
) =>
  apiFetch<TaskRule>(
    id ? `/tasks/rules/${id}` : `/tasks/projects/${projectId}/rules`,
    { method: id ? "PUT" : "POST", body: input },
  );
export const removeRule = (id: string) =>
  apiFetch<unknown>(`/tasks/rules/${id}`, { method: "DELETE" });
export const listRuleRuns = (id: string) =>
  apiFetch<TaskRuleRun[]>(`/tasks/rules/${id}/runs`);

export interface TaskTimer {
  taskId: string;
  taskKey: string;
  startedAt: string;
}
export const getTimer = () =>
  apiFetch<{ timer: TaskTimer | null }>("/tasks/timer");
export const startTimer = (taskId: string) =>
  post<unknown>(`/tasks/${taskId}/timer`, {});
export const stopTimer = (input: {
  spentOn: string;
  note: string;
  billable: boolean;
}) => post<unknown>("/tasks/timer/stop", input);
export const discardTimer = () =>
  apiFetch<unknown>("/tasks/timer", { method: "DELETE" });
export const getTimesheetWeek = (week: string) =>
  apiFetch<TaskTimesheetWeek>(`/tasks/timesheets?week=${week}`);
export const submitTimesheet = (week: string) =>
  post<unknown>("/tasks/timesheets", { week });
export const listTimesheetsToApprove = () =>
  apiFetch<TaskTimesheet[]>("/tasks/timesheets/to-approve");
export const getProjectReport = (projectId: string, days: number) =>
  apiFetch<TaskProjectReport>(
    `/tasks/projects/${projectId}/reports?days=${days}`,
  );
export const listProjectUpdates = (projectId: string) =>
  apiFetch<TaskProjectUpdates>(`/tasks/projects/${projectId}/updates`);
export const addProjectUpdate = (
  projectId: string,
  input: { health: TaskProjectHealth; body: string },
) => post<unknown>(`/tasks/projects/${projectId}/updates`, input);
export const searchTasks = (q: string, limit: number, offset: number) =>
  apiFetch<{ rows: Task[]; total: number }>(
    `/tasks${buildQueryString({ q, limit, offset })}`,
  );
export const rankTask = (
  id: string,
  input: { afterId?: string; beforeId?: string },
) => put<unknown>(`/tasks/${id}/rank`, input);
export type PortfolioInput = {
  name: string;
  description: string;
  projectIds: string[];
};
export const listPortfolios = () =>
  apiFetch<TaskPortfolio[]>("/tasks/portfolios");
export const savePortfolio = (id: string | null, input: PortfolioInput) =>
  id
    ? put<unknown>(`/tasks/portfolios/${id}`, input)
    : post<unknown>("/tasks/portfolios", input);
export const deletePortfolio = (id: string) =>
  remove(`/tasks/portfolios/${id}`);
export const getPlan = (projectId: string, baselineId?: string) =>
  apiFetch<TaskPlan>(
    `/tasks/projects/${projectId}/plan${buildQueryString({ baselineId })}`,
  );
export const listBaselines = (projectId: string) =>
  apiFetch<TaskBaseline[]>(`/tasks/projects/${projectId}/baselines`);
export const saveBaseline = (projectId: string, name: string) =>
  post<{ id: string }>(`/tasks/projects/${projectId}/baselines`, { name });
export const deleteBaseline = (projectId: string, id: string) =>
  remove(`/tasks/projects/${projectId}/baselines/${id}`);
export const getWorkload = (from?: string) =>
  apiFetch<TaskWorkload>(`/tasks/workload${buildQueryString({ from })}`);
export const listTaskDocuments = (taskId: string) =>
  apiFetch<TaskDocumentLink[]>(`/tasks/${taskId}/documents`);
export const linkDocument = (taskId: string, documentId: string) =>
  post<unknown>(`/tasks/${taskId}/documents`, { documentId });
export const unlinkDocument = (taskId: string, documentId: string) =>
  remove(`/tasks/${taskId}/documents/${documentId}`);
export const searchPages = (search: string) =>
  apiFetch<{ rows: { id: string; title: string }[] }>(
    `/documents/pages${buildQueryString({ search, limit: 10 })}`,
  );
export const getHints = (projectId: string, title: string) =>
  apiFetch<TaskHints>(
    `/tasks/hints${buildQueryString({ projectId, title })}`,
  );
export type KeyResultInput = Omit<TaskKeyResult, "id" | "percent">;
export const listKeyResults = (taskId: string) =>
  apiFetch<TaskKeyResult[]>(`/tasks/${taskId}/key-results`);
export const addKeyResult = (taskId: string, input: KeyResultInput) =>
  post<unknown>(`/tasks/${taskId}/key-results`, input);
export const updateKeyResult = (
  taskId: string,
  id: string,
  input: KeyResultInput,
) => put<unknown>(`/tasks/${taskId}/key-results/${id}`, input);
export const removeKeyResult = (taskId: string, id: string) =>
  remove(`/tasks/${taskId}/key-results/${id}`);
export const listExportSchedules = () =>
  apiFetch<TaskExportSchedule[]>("/tasks/export-schedules");
export const createExportSchedule = (input: {
  projectId?: string;
  format: TaskExportFormat;
  frequency: TaskRepeatFrequency;
}) => post<unknown>("/tasks/export-schedules", input);
export const removeExportSchedule = (id: string) =>
  remove(`/tasks/export-schedules/${id}`);
export const downloadExportRun = (runId: string) =>
  apiDownload(`/tasks/export-runs/${runId}/download`);
export const listRequests = (query: {
  projectId?: string;
  status?: TaskRequestStatus;
  limit: number;
  offset: number;
}) =>
  apiFetch<{ rows: TaskRequest[]; total: number }>(
    `/tasks/requests${buildQueryString(query)}`,
  );
export const createRequest = (input: {
  projectId: string;
  title: string;
  details?: string;
}) => post<unknown>("/tasks/requests", input);
export const acceptRequest = (id: string) =>
  post<unknown>(`/tasks/requests/${id}/accept`, {});
export const declineRequest = (id: string, note: string) =>
  post<unknown>(`/tasks/requests/${id}/decline`, { note });
export const getSla = (projectId: string) =>
  apiFetch<TaskSla>(`/tasks/projects/${projectId}/sla`);
export const saveSla = (projectId: string, sla: TaskSla) =>
  apiFetch<TaskSla>(`/tasks/projects/${projectId}/sla`, {
    method: "PUT",
    body: sla,
  });
