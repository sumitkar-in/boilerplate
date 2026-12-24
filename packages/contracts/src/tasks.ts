export const TASKS_FEATURE_KEY = 'tasks';

export const TASK_STATUSES = ['backlog', 'todo', 'in_progress', 'review', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_DONE_STATUS: TaskStatus = 'done';

export const TASK_PRIORITIES = ['lowest', 'low', 'medium', 'high', 'urgent'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_TYPES = ['task', 'bug', 'story', 'epic', 'subtask'] as const;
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
} as const;

export const TASK_LIMITS = {
  titleLength: 255,
  descriptionLength: 20_000,
  commentLength: 4_000,
  labelLength: 64,
  labelsPerTask: 20,
  peoplePerTask: 50,
  bulkSize: 200,
  attachmentBytes: 5 * 1024 * 1024,
  csvBytes: 2 * 1024 * 1024,
  boardPageSize: 50,
  storyPoints: 1_000,
  minutes: 1_000_000,
} as const;
