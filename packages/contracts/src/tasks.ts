export const TASKS_FEATURE_KEY = 'tasks';

/** What a status means. Projects name their own statuses; code reads only the category. */
export const TASK_STATUS_CATEGORIES = ['todo', 'in_progress', 'done'] as const;
export type TaskStatusCategory = (typeof TASK_STATUS_CATEGORIES)[number];

/** A status key, one of those of the task's project. */
export type TaskStatus = string;

/** What a new project starts with. */
export const TASK_DEFAULT_STATUSES: ReadonlyArray<{
  key: string;
  name: string;
  category: TaskStatusCategory;
}> = [
  { key: 'backlog', name: 'Backlog', category: 'todo' },
  { key: 'todo', name: 'To do', category: 'todo' },
  { key: 'in_progress', name: 'In progress', category: 'in_progress' },
  { key: 'review', name: 'Review', category: 'in_progress' },
  { key: 'done', name: 'Done', category: 'done' },
];

/** What a status may ask of a task before the task can enter it. */
export const TASK_STATUS_REQUIREMENTS = [
  'assignee',
  'dueDate',
  'description',
  'storyPoints',
  'estimateMinutes',
  'blockersDone',
] as const;
export type TaskStatusRequirement = (typeof TASK_STATUS_REQUIREMENTS)[number];

export const TASK_STATUS_LIMITS = {
  keyLength: 32,
  nameLength: 60,
  perProject: 20,
  wip: 1_000,
} as const;

export const TASK_PRIORITIES = ['lowest', 'low', 'medium', 'high', 'urgent'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_TYPES = [
  'task',
  'bug',
  'story',
  'epic',
  'goal',
  'subtask',
  'request',
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_SPRINT_STATUSES = ['planned', 'active', 'closed'] as const;
export type TaskSprintStatus = (typeof TASK_SPRINT_STATUSES)[number];

export const TASK_CUSTOM_FIELD_TYPES = ['text', 'number', 'date', 'select'] as const;
export type TaskCustomFieldType = (typeof TASK_CUSTOM_FIELD_TYPES)[number];

export const TASK_LINK_TYPES = ['blocks', 'relates', 'duplicates'] as const;
export type TaskLinkType = (typeof TASK_LINK_TYPES)[number];

export const TASK_EVENTS = {
  created: 'tasks.task.created',
  updated: 'tasks.task.updated',
  commented: 'tasks.comment.added',
  due: 'tasks.task.due',
  reminder: 'tasks.reminder.due',
  approvalRequested: 'tasks.approval.requested',
  approvalDecided: 'tasks.approval.decided',
} as const;

/** The approval subject for a task waiting to enter a status. */
export const TASK_APPROVAL_SUBJECT = 'tasks.status';

export const TASK_LIMITS = {
  titleLength: 255,
  descriptionLength: 20_000,
  commentLength: 4_000,
  labelLength: 64,
  labelsPerTask: 20,
  peoplePerTask: 50,
  bulkSize: 200,
  remindersPerTask: 10,
  checklistItems: 100,
  attachmentBytes: 5 * 1024 * 1024,
  csvBytes: 2 * 1024 * 1024,
  boardPageSize: 50,
  storyPoints: 1_000,
  minutes: 1_000_000,
} as const;

/** Lengths of the smaller text fields, the same in the form and in the API. */
export const TASK_INPUT_LIMITS = {
  projectName: 160,
  projectCode: 12,
  projectFolder: 80,
  projectDescription: 2_000,
  sprintName: 160,
  sprintGoal: 2_000,
  fieldLabel: 255,
  timeNote: 1_000,
  search: 255,
} as const;

/** An open project is for everyone with access to Tasks; a private one for its members, owners and admins. */
export const TASK_PROJECT_VISIBILITIES = ['open', 'private'] as const;
export type TaskProjectVisibility = (typeof TASK_PROJECT_VISIBILITIES)[number];

export const TASK_PROJECT_ROLES = ['viewer', 'member', 'manager'] as const;
export type TaskProjectRole = (typeof TASK_PROJECT_ROLES)[number];

export const TASK_PROJECT_MEMBER_LIMIT = 500;

/** Ways a project's tasks are grouped, and the task field that holds each. */
export const TASK_GROUPING_FIELDS = {
  section: 'sectionId',
  component: 'componentId',
  category: 'categoryId',
  milestone: 'milestoneId',
  release: 'releaseId',
} as const;
export type TaskGroupingKind = keyof typeof TASK_GROUPING_FIELDS;
export const TASK_GROUPING_KINDS = Object.keys(TASK_GROUPING_FIELDS) as TaskGroupingKind[];
/** Kinds that have a date to reach and can be marked reached. */
export const TASK_DATED_GROUPINGS: readonly TaskGroupingKind[] = ['milestone', 'release'];
export const TASK_GROUPING_LIMIT = 200;

export const TASK_TEMPLATE_KINDS = ['task', 'project'] as const;
export type TaskTemplateKind = (typeof TASK_TEMPLATE_KINDS)[number];

export const TASK_REPEAT_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;
export type TaskRepeatFrequency = (typeof TASK_REPEAT_FREQUENCIES)[number];

export const TASK_REPEAT_LIMITS = { interval: 365, dueInDays: 365 } as const;
export const TASK_TEMPLATE_LIMIT = 200;

/** Most bars a calendar, timeline or Gantt chart draws at once. */
export const TASK_SCHEDULE_LIMIT = 500;
export const TASK_GROUP_BY = ['none', 'primaryAssigneeId', 'priority', 'type', 'sectionId'] as const;
export type TaskGroupBy = (typeof TASK_GROUP_BY)[number];

export const TASK_RULE_TRIGGERS = [
  'created',
  'status_changed',
  'overdue',
  'in_status_for',
] as const;
export type TaskRuleTrigger = (typeof TASK_RULE_TRIGGERS)[number];

export const TASK_RULE_ACTIONS = [
  'set_status',
  'set_priority',
  'add_label',
  'assign',
  'notify',
] as const;
export type TaskRuleActionType = (typeof TASK_RULE_ACTIONS)[number];

export const TASK_ASSIGN_STRATEGIES = [
  'person',
  'round_robin',
  'least_loaded',
] as const;
export type TaskAssignStrategy = (typeof TASK_ASSIGN_STRATEGIES)[number];

export const TASK_NOTIFY_TARGETS = ['managers', 'assignees'] as const;
export type TaskNotifyTarget = (typeof TASK_NOTIFY_TARGETS)[number];

export const TASK_RULE_LIMITS = {
  perProject: 50,
  actions: 5,
  hours: 8760,
} as const;

export interface TaskRuleConditions {
  priority?: string;
  type?: string;
  label?: string;
  unassigned?: boolean;
}

export interface TaskRuleAction {
  type: TaskRuleActionType;
  status?: string;
  priority?: string;
  label?: string;
  strategy?: TaskAssignStrategy;
  employeeId?: string;
  to?: TaskNotifyTarget;
}

export const TASK_TIMESHEET_SUBJECT = 'tasks.timesheet';

export interface TaskTimesheetEntry {
  logId: string;
  taskId: string;
  taskKey: string;
  /** Only for a reader who may open the task. */
  title?: string;
  spentOn: string;
  minutes: number;
  billable: boolean;
  note: string;
}
export interface TaskTimesheet {
  id: string;
  userId: string;
  employeeName: string | null;
  weekStart: string;
  state: 'submitted' | 'approved' | 'rejected';
  approvalRequestId: string | null;
  entries: TaskTimesheetEntry[];
}
export interface TaskTimesheetWeek {
  weekStart: string;
  sheet: TaskTimesheet | null;
  /** What the sheet holds, or what it would hold if sent now. */
  entries: TaskTimesheetEntry[];
}

export const TASK_REACTIONS = [
  'like',
  'love',
  'celebrate',
  'seen',
  'done',
] as const;
export type TaskReaction = (typeof TASK_REACTIONS)[number];

/** How many days back a project report may look. */
export const TASK_REPORT_DAYS = { min: 7, default: 30, max: 180 } as const;

export interface TaskFlowDay {
  date: string;
  todo: number;
  inProgress: number;
  done: number;
}
export interface TaskDurationStats {
  count: number;
  averageDays: number | null;
  medianDays: number | null;
}
export interface TaskProjectReport {
  flow: TaskFlowDay[];
  cycle: TaskDurationStats;
  lead: TaskDurationStats;
  progress: { total: number; done: number; overdue: number };
  workload: {
    employeeId: string | null;
    name: string | null;
    open: number;
    overdue: number;
    estimateMinutes: number;
  }[];
  velocity: { sprint: string; points: number; tasks: number }[];
  /** Open tasks likely to be late, most reasons first. */
  atRisk: TaskAtRisk[];
}

export const TASK_PROJECT_HEALTH = [
  'on_track',
  'at_risk',
  'off_track',
] as const;
export type TaskProjectHealth = (typeof TASK_PROJECT_HEALTH)[number];

export const TASK_UPDATE_LIMITS = { body: 4000, shown: 20 } as const;

export interface TaskProjectUpdate {
  id: string;
  health: TaskProjectHealth;
  body: string;
  authorName: string | null;
  createdAt: string;
}

export interface TaskProjectUpdates {
  canPost: boolean;
  rows: TaskProjectUpdate[];
}

/** Keys that act on the task list, when nothing is being typed into. */
export const TASK_SHORTCUTS = {
  n: 'new',
  '/': 'search',
  b: 'board',
  l: 'list',
  '?': 'help',
} as const;
export type TaskShortcut =
  (typeof TASK_SHORTCUTS)[keyof typeof TASK_SHORTCUTS];

export function taskShortcutFor(press: {
  key: string;
  withModifier: boolean;
  /** The focus is in a field, or a dialog is open. */
  busy: boolean;
}): TaskShortcut | null {
  if (press.busy || press.withModifier) return null;
  return TASK_SHORTCUTS[press.key as keyof typeof TASK_SHORTCUTS] ?? null;
}

export type TaskPreviewKind = 'image' | 'pdf' | 'text';

/**
 * How an attachment can be shown in the page. Only formats that cannot run anything: no SVG and no HTML,
 * whatever the uploader called the file.
 */
export function taskPreviewKind(contentType: string): TaskPreviewKind | null {
  if (/^image\/(png|jpeg|gif|webp)$/.test(contentType)) return 'image';
  if (contentType === 'application/pdf') return 'pdf';
  return /^text\/(plain|csv|markdown)$/.test(contentType) ? 'text' : null;
}

export const TASK_QUERY_LIMITS = { length: 300, terms: 20 } as const;

export const TASK_PORTFOLIO_LIMITS = {
  name: 120,
  description: 500,
  projects: 100,
} as const;

export interface TaskPortfolioProject {
  id: string;
  code: string;
  name: string;
  health: TaskProjectHealth | null;
  total: number;
  done: number;
  overdue: number;
}

/** Only the projects the reader may see are listed or counted. */
export interface TaskPortfolio {
  id: string;
  name: string;
  description: string;
  projects: TaskPortfolioProject[];
}

export const TASK_BASELINE_LIMITS = { name: 80, perProject: 20 } as const;

export interface TaskBaseline {
  id: string;
  name: string;
  createdAt: string;
}

export interface TaskSlip {
  taskId: string;
  taskKey: string;
  title: string;
  baselineDue: string | null;
  due: string | null;
  /** Days later than the baseline; negative is earlier. Null when either has no date. */
  slipDays: number | null;
}

export interface TaskPlan {
  /** Tasks whose delay would move the end of the project, in the order they run. */
  critical: { taskId: string; taskKey: string; title: string }[];
  /** Days along the critical path. */
  length: number;
  /** Some tasks block each other in a circle and are left out of the path. */
  cycle: boolean;
  /** Empty unless a baseline was asked for. */
  slips: TaskSlip[];
  addedSince: number;
  /** The project has more tasks than are planned over, so the figures are partial. */
  truncated: boolean;
}

export const TASK_WORKLOAD_WEEKS = { default: 6, max: 12 } as const;
/** A task spanning longer than this is spread over only its last part. */
export const TASK_WORKLOAD_SPAN_DAYS = 730;

export interface TaskWorkloadPerson {
  employeeId: string;
  name: string;
  /** One per week, in hours. */
  weeks: { capacity: number; planned: number }[];
  /** Open tasks with dates but no estimate, so not in the figures. */
  unestimated: number;
  /** Open tasks with no dates at all. */
  unscheduled: number;
}

export interface TaskWorkload {
  /** First day of each week. */
  weeks: string[];
  people: TaskWorkloadPerson[];
}

/** Feature key of the Documents module, whose pages a task may link. */
export const DOCUMENTS_FEATURE_KEY = 'documents';
export const TASK_DOCUMENT_LIMIT = 20;

export interface TaskDocumentLink {
  id: string;
  title: string;
  slug: string;
  spaceKey: string;
}

/**
 * How alike two titles must be, from 0 to 1, to warn of a duplicate or to learn from; how many of
 * the project's newest tasks are compared, and how many matches must agree before suggesting.
 */
export const TASK_SIMILARITY = {
  duplicate: 0.7,
  related: 0.3,
  shown: 5,
  compared: 1000,
  agreeing: 2,
} as const;

export interface TaskHints {
  /** Tasks that look like the same thing, most alike first. */
  similar: { id: string; taskKey: string; title: string; status: string }[];
  /** Taken from how related tasks went; a part is absent where they do not say. */
  suggestion: {
    priority?: TaskPriority;
    assigneeId?: string;
    dueDate?: string;
    /** How many related tasks it rests on. */
    basedOn: number;
  };
}

/** How close a due date counts as soon, and how many tasks at risk a report lists. */
export const TASK_RISK = { soonDays: 3, shown: 20 } as const;

export const TASK_RISK_REASONS = [
  'overdue',
  'blocked',
  'blocker_late',
  'not_started',
  'over_estimate',
  'unassigned',
] as const;
export type TaskRiskReason = (typeof TASK_RISK_REASONS)[number];

export interface TaskAtRisk {
  taskKey: string;
  title: string;
  dueDate: string | null;
  reasons: TaskRiskReason[];
}

export const TASK_KEY_RESULT_LIMITS = {
  title: 200,
  perGoal: 10,
  value: 1_000_000_000_000,
} as const;

export interface TaskKeyResult {
  id: string;
  title: string;
  /** Where it began, where it should get to and where it is. A target below the start counts down. */
  start: number;
  target: number;
  current: number;
  /** 0 to 100. */
  percent: number;
}

export const TASK_EXPORT_FORMATS = ['csv', 'json'] as const;
export type TaskExportFormat = (typeof TASK_EXPORT_FORMATS)[number];
export const TASK_EXPORT_LIMITS = { schedulesPerUser: 10, keptRuns: 10 } as const;

export interface TaskExportRun {
  id: string;
  createdAt: string;
  rowCount: number;
  /** Why no file was made. */
  error: string | null;
}

export interface TaskExportSchedule {
  id: string;
  projectId: string | null;
  projectName: string | null;
  format: TaskExportFormat;
  frequency: TaskRepeatFrequency;
  nextOn: string;
  runs: TaskExportRun[];
}

export const TASK_REQUEST_STATUSES = ['new', 'accepted', 'declined'] as const;
export type TaskRequestStatus = (typeof TASK_REQUEST_STATUSES)[number];
export const TASK_REQUEST_LIMITS = { title: 255, details: 4_000, note: 500 } as const;

export interface TaskRequest {
  id: string;
  projectId: string;
  title: string;
  details: string;
  requesterName: string;
  status: TaskRequestStatus;
  /** Why it was declined. */
  note: string | null;
  /** The task made from it, once accepted and while the reader may open it. */
  taskKey: string | null;
  createdAt: string;
  decisionDueAt: string | null;
  finishDueAt: string | null;
  /** Targets that were missed. */
  breaches: TaskSlaBreach[];
}

export const TASK_FORM_LIMITS = {
  name: 120,
  intro: 2_000,
  questions: 10,
  label: 200,
  answer: 1_000,
  perProject: 20,
  requesterName: 100,
  email: 140,
} as const;

export interface TaskFormQuestion {
  label: string;
  required: boolean;
}

/** What someone filling a form is shown. */
export interface TaskFormView {
  name: string;
  intro: string;
  questions: TaskFormQuestion[];
}

export interface TaskForm extends TaskFormView {
  id: string;
  projectId: string;
  enabled: boolean;
  /** Whether a link lets people without an account fill it in. */
  hasPublicLink: boolean;
}

export const TASK_SLA_MAX_HOURS = 8_760;

/** Elapsed hours a project allows to decide a request and to finish its task; null for no target. */
export interface TaskSla {
  decisionHours: number | null;
  finishHours: number | null;
}

export const TASK_SLA_BREACHES = ['decision', 'finish'] as const;
export type TaskSlaBreach = (typeof TASK_SLA_BREACHES)[number];
