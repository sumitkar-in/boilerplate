import type {
  TaskPriority,
  TaskStatusCategory,
  TaskType,
} from '@boilerplate/contracts';

/** What a template or a repeating task remembers of a task. No people, dates or groups. */
export type TaskContent = {
  title: string;
  description: string;
  type: TaskType;
  priority: TaskPriority;
  labels: string[];
  storyPoints: number | null;
  estimateMinutes: number | null;
  checklist: string[];
};

export type ProjectContent = {
  description: string;
  folder: string;
  statuses: Array<{
    key: string;
    name: string;
    category: TaskStatusCategory;
    position: number;
    wipLimit: number | null;
    allowedTo: string[] | null;
    requirements: string[];
    /** Missing from templates saved before it was remembered. */
    requiresApproval?: boolean;
  }>;
  customFields: Array<{
    fieldKey: string;
    label: string;
    type: string;
    options: string[];
  }>;
  groupings: Array<{ kind: string; name: string }>;
};
