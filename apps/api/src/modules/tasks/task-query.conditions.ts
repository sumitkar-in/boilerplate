import { BadRequestException } from '@nestjs/common';
import {
  and,
  eq,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  parseTaskQuery,
  TaskQueryError,
  type QueryTerm,
} from './domain/task-query';
import { task } from './entities/task';
import { taskProject } from './entities/task-project';

const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

const unassigned = () => sql`jsonb_array_length(${task.assigneeIds}) = 0`;

/** One condition per term; the caller ANDs them with what the reader may see. */
export function queryConditions(
  query: string,
  me: string | null,
  today: Date,
): SQL[] {
  let terms: QueryTerm[];
  try {
    terms = parseTaskQuery(query);
  } catch (err) {
    if (err instanceof TaskQueryError)
      throw new BadRequestException(err.message);
    throw err;
  }
  return terms.map((term) => {
    const condition = one(term, me, today);
    // A missing value must count as "not this", or `-due<x` would drop tasks with no date.
    return term.not ? sql`not coalesce(${condition}, false)` : condition;
  });
}

function one(term: QueryTerm, me: string | null, today: Date): SQL {
  switch (term.field) {
    case 'text': {
      const like = `%${escapeLike(term.value)}%`;
      return or(ilike(task.title, like), ilike(task.taskKey, like))!;
    }
    case 'due':
      return (term.op === '<' ? lt : gt)(task.dueDate, new Date(term.value));
    case 'is':
      if (term.value === 'open') return isNull(task.completedAt);
      if (term.value === 'done') return isNotNull(task.completedAt);
      if (term.value === 'unassigned') return unassigned();
      return and(lt(task.dueDate, today), isNull(task.completedAt))!;
    case 'assignee':
      return me ? sql`${task.assigneeIds} ? ${me}` : sql`false`;
    case 'label':
      return or(...term.values.map((v) => sql`${task.labels} ? ${v}`))!;
    case 'project':
      return sql`exists (select 1 from ${taskProject} where ${and(
        eq(taskProject.id, task.projectId),
        inArray(
          sql`lower(${taskProject.code})`,
          term.values.map((v) => v.toLowerCase()),
        ),
      )})`;
    default:
      return inArray(task[term.field], term.values as never[]);
  }
}
