import { TASK_PRIORITIES, TASK_TYPES } from '@boilerplate/contracts';

export const TASK_CSV_HEADER = [
  'Key',
  'Title',
  'Description',
  'Type',
  'Status',
  'Priority',
  'Assignee Email',
  'Labels',
  'Start Date',
  'Due Date',
  'Story Points',
];

export interface ParsedTaskRow {
  title: string;
  description?: string;
  type?: (typeof TASK_TYPES)[number];
  /** A status key of the project; checked when the row is created. */
  status?: string;
  priority?: (typeof TASK_PRIORITIES)[number];
  assigneeEmail?: string;
  labels?: string[];
  startDate?: string;
  dueDate?: string;
  storyPoints?: number;
}

/** Maps a header row to column positions; throws when Title is missing. */
export function columnIndex(header: string[]): Map<string, number> {
  const index = new Map(
    header.map((cell, i) => [cell.trim().toLowerCase(), i]),
  );
  if (!index.has('title'))
    throw new Error('CSV header must include a "Title" column');
  return index;
}

function oneOf<T extends string>(
  allowed: readonly T[],
  value: string,
  name: string,
): T | undefined {
  if (!value) return undefined;
  const normalized = value.toLowerCase().replace(/[\s-]+/g, '_') as T;
  if (!allowed.includes(normalized))
    throw new Error(`Unknown ${name} "${value}"`);
  return normalized;
}

export function parseTaskRow(
  cells: string[],
  index: Map<string, number>,
): ParsedTaskRow {
  const get = (name: string) => (cells[index.get(name) ?? -1] ?? '').trim();
  const title = get('title');
  if (!title) throw new Error('Title is required');
  if (title.length > 255) throw new Error('Title is too long');
  const dueDate = get('due date');
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate))
    throw new Error('Due Date must be YYYY-MM-DD');
  const startDate = get('start date');
  if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate))
    throw new Error('Start Date must be YYYY-MM-DD');
  const points = get('story points');
  if (points && !/^\d{1,3}$/.test(points))
    throw new Error('Story Points must be a whole number');
  return {
    title,
    description: get('description') || undefined,
    type: oneOf(TASK_TYPES, get('type'), 'type'),
    status:
      get('status')
        .toLowerCase()
        .replace(/[\s-]+/g, '_') || undefined,
    priority: oneOf(TASK_PRIORITIES, get('priority'), 'priority'),
    assigneeEmail: get('assignee email').toLowerCase() || undefined,
    labels: get('labels')
      ? get('labels')
          .split(';')
          .map((label) => label.trim())
          .filter(Boolean)
      : undefined,
    startDate: startDate || undefined,
    dueDate: dueDate || undefined,
    storyPoints: points ? Number(points) : undefined,
  };
}

/** The same columns as the CSV, named as JSON properties, in the same order. */
export const TASK_JSON_KEYS = [
  'key',
  'title',
  'description',
  'type',
  'status',
  'priority',
  'assigneeEmail',
  'labels',
  'startDate',
  'dueDate',
  'storyPoints',
];

export function tasksToJson(rows: string[][]): string {
  return JSON.stringify(
    rows.map((row) =>
      Object.fromEntries(
        TASK_JSON_KEYS.map((key, i) => [
          key,
          key === 'labels'
            ? row[i].split(';').filter(Boolean)
            : key === 'storyPoints' && row[i]
              ? Number(row[i])
              : row[i],
        ]),
      ),
    ),
    null,
    2,
  );
}

/** A JSON array of tasks as a header and rows, so it is checked exactly as a CSV is. */
export function jsonTable(text: string): string[][] {
  let items: unknown;
  try {
    items = JSON.parse(text);
  } catch {
    throw new Error('The file is not valid JSON');
  }
  if (
    !Array.isArray(items) ||
    !items.every((i) => i && typeof i === 'object' && !Array.isArray(i))
  )
    throw new Error('The JSON must be an array of tasks');
  const cell = (value: unknown): string => {
    if (Array.isArray(value)) return value.map(cell).join(';');
    if (typeof value === 'number') return String(value);
    return typeof value === 'string' ? value : '';
  };
  return [
    TASK_CSV_HEADER,
    ...(items as Record<string, unknown>[]).map((item) =>
      TASK_JSON_KEYS.map((key) => cell(item[key])),
    ),
  ];
}
