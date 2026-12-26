import {
  TASK_PRIORITIES,
  TASK_QUERY_LIMITS,
  TASK_TYPES,
} from '@boilerplate/contracts';

export type QueryTerm =
  | { field: 'text'; value: string; not: boolean }
  | {
      field: 'status' | 'priority' | 'type' | 'label' | 'project' | 'assignee';
      values: string[];
      not: boolean;
    }
  | { field: 'is'; value: QueryState; not: boolean }
  | { field: 'due'; op: '<' | '>'; value: string; not: boolean };

const STATES = ['open', 'done', 'overdue', 'unassigned'] as const;
type QueryState = (typeof STATES)[number];

export class TaskQueryError extends Error {}

/** A word, or `name:value`, where either may be "quoted to keep spaces", optionally led by `-`. */
const TOKEN = /-?(?:[a-z]+(?::|<|>))?(?:"[^"]*"|[^\s"]+)/gi;

const oneOf = (field: string, values: string[], allowed: readonly string[]) => {
  const wrong = values.find((v) => !allowed.includes(v));
  if (wrong !== undefined)
    throw new TaskQueryError(
      `${field} must be one of ${allowed.join(', ')}, not "${wrong}"`,
    );
};

const unquote = (value: string) => value.replace(/^"|"$/g, '');

function term(token: string): QueryTerm {
  const not = token.startsWith('-') && token.length > 1;
  const body = not ? token.slice(1) : token;
  const found = /^([a-z]+)(:|<|>)(.+)$/i.exec(body);
  if (!found) return { field: 'text', value: unquote(body), not };
  const [, name, op, rest] = found;
  const field = name.toLowerCase();
  const value = unquote(rest);
  if (field === 'due') {
    if (op === ':' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
      throw new TaskQueryError('Write due<2026-01-31 or due>2026-01-31');
    if (Number.isNaN(Date.parse(value)))
      throw new TaskQueryError(`"${value}" is not a date`);
    return { field, op: op as '<' | '>', value, not };
  }
  if (op !== ':') throw new TaskQueryError(`Only due takes ${op}`);
  if (field === 'is') {
    oneOf('is', [value], STATES);
    return { field, value: value as QueryState, not };
  }
  const values = value.split(',').filter(Boolean);
  if (!values.length) throw new TaskQueryError(`${field} needs a value`);
  if (field === 'priority') oneOf(field, values, TASK_PRIORITIES);
  else if (field === 'type') oneOf(field, values, TASK_TYPES);
  else if (field === 'assignee') oneOf(field, values, ['me']);
  else if (!['status', 'label', 'project'].includes(field))
    throw new TaskQueryError(`There is no field "${name}"`);
  return {
    field: field as 'status' | 'priority' | 'type' | 'label' | 'project',
    values,
    not,
  };
}

/** `status:done -label:ui due<2026-02-01 is:open login page` */
export function parseTaskQuery(query: string): QueryTerm[] {
  const tokens = query.match(TOKEN) ?? [];
  if (tokens.length > TASK_QUERY_LIMITS.terms)
    throw new TaskQueryError('That query has too many parts');
  return tokens.map(term);
}
