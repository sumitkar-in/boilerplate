import type { TaskReaction } from "@boilerplate/contracts";
import type {
  TaskCustomFieldType,
  TaskLinkType,
  TaskPriority,
  TaskSprintStatus,
  TaskGroupingKind,
  TaskProjectRole,
  TaskRepeatFrequency,
  TaskTemplateKind,
  TaskProjectVisibility,
  TaskStatus,
  TaskStatusCategory,
  TaskStatusRequirement,
  TaskType,
} from "@boilerplate/contracts";

export type TaskAccess = "view" | "comment" | "edit" | "manage";

export type TaskProject = {
  id: string;
  name: string;
  code: string;
  description: string;
  archivedAt: string | null;
  starred: boolean;
  visibility: TaskProjectVisibility;
  folder: string;
  /** What the signed-in person may do here; the server enforces the same. */
  access: TaskAccess;
};

export type TaskProjectPerson = {
  userId: string;
  name: string | null;
  email: string;
  role: TaskProjectRole | null;
};

export type Task = {
  id: string;
  taskKey: string;
  projectId: string;
  sprintId: string | null;
  parentId: string | null;
  title: string;
  description: string;
  type: TaskType;
  status: TaskStatus;
  priority: TaskPriority;
  primaryAssigneeId: string | null;
  assigneeIds: string[];
  watcherIds: string[];
  labels: string[];
  customFields: Record<string, string>;
  startDate: string | null;
  archivedAt: string | null;
  reporterId: string | null;
  sectionId: string | null;
  componentId: string | null;
  categoryId: string | null;
  milestoneId: string | null;
  releaseId: string | null;
  dueDate: string | null;
  storyPoints: number | null;
  estimateMinutes: number | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TaskInput = Partial<
  Omit<Task, "id" | "taskKey" | "completedAt" | "createdAt" | "updatedAt">
>;

export type TaskSummary = Pick<Task, "id" | "taskKey" | "title" | "status">;

export type TaskCustomField = {
  id: string;
  projectId: string;
  fieldKey: string;
  label: string;
  type: TaskCustomFieldType;
  options: string[];
};

export type TaskSprint = {
  id: string;
  projectId: string;
  name: string;
  goal: string;
  status: TaskSprintStatus;
  startDate: string | null;
  endDate: string | null;
};

export type TaskComment = {
  id: string;
  authorUserId: string | null;
  authorName: string | null;
  body: string;
  mentionIds: string[];
  createdAt: string;
  parentId: string | null;
  reactions: { kind: TaskReaction; count: number; mine: boolean }[];
};

export type TaskActivity = {
  id: string;
  actorName: string | null;
  message: string;
  createdAt: string;
};

export type TaskLink = {
  id: string;
  type: TaskLinkType;
  direction: "in" | "out";
  task: TaskSummary;
};

export type TaskTimeLog = {
  id: string;
  userId: string;
  userName: string | null;
  minutes: number;
  note: string;
  spentOn: string;
  billable: boolean;
};

export type TaskAttachment = {
  contentType: string;
  id: string;
  fileName: string;
  sizeBytes: number;
};

export type TaskChecklistItem = { id: string; title: string; done: boolean };

export type TaskDetail = Task & {
  /** A status someone still has to let it into. */
  pendingApproval?: {
    requestId: string;
    toStatus: string;
    canDecide: boolean;
  };
  statusName: string;
  /** What you may do with this task. */
  access: TaskAccess;
  currentUserId: string;
  comments: TaskComment[];
  activity: TaskActivity[];
  timeLogs: TaskTimeLog[];
  attachments: TaskAttachment[];
  links: TaskLink[];
  subtasks: TaskSummary[];
  checklist: TaskChecklistItem[];
  customFieldDefinitions: TaskCustomField[];
};

export type TaskListParams = {
  search?: string;
  projectId?: string;
  sprintId?: string;
  /** Only tasks in no sprint. */
  backlog?: boolean;
  sectionId?: string;
  componentId?: string;
  categoryId?: string;
  milestoneId?: string;
  releaseId?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  type?: TaskType;
  assigneeIds?: string;
  mine?: boolean;
  overdue?: boolean;
  /** Query language. */
  q?: string;
  archived?: boolean;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  limit?: number;
  offset?: number;
};

export type BurndownPoint = { date: string; remaining: number; ideal: number };

export type CsvJob = {
  state: string;
  error: string | null;
  result: {
    created?: number;
    skipped?: number;
    errors?: Array<{ line: number; message: string }>;
  } | null;
};

export type TaskStatusRow = {
  id: string;
  key: string;
  name: string;
  category: TaskStatusCategory;
  position: number;
  wipLimit: number | null;
  allowedTo: string[] | null;
  requirements: TaskStatusRequirement[];
  requiresApproval: boolean;
};

export type TaskGrouping = {
  id: string;
  projectId: string;
  kind: TaskGroupingKind;
  name: string;
  dueDate: string | null;
  doneAt: string | null;
  total: number;
  done: number;
};

export type TaskTemplate = { id: string; kind: TaskTemplateKind; name: string };

export type TaskRecurrence = {
  id: string;
  content: { title: string };
  frequency: TaskRepeatFrequency;
  every: number;
  nextOn: string;
  active: boolean;
  lastError: string | null;
};

export type ScheduleItem = {
  id: string;
  taskKey: string;
  title: string;
  type: TaskType;
  startDate: string | null;
  dueDate: string | null;
  completedAt: string | null;
  assigneeId?: string | null;
  blockedBy?: string[];
};

export type RoadmapItem = ScheduleItem & {
  projectName: string;
  total: number;
  done: number;
  keyResultPercent: number | null;
};
