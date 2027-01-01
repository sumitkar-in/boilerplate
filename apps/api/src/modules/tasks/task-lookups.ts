import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { and, eq, not, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  accessLevel,
  allows,
  isGuest,
  seesEveryProject,
  type AccessLevel,
  type Caller,
} from './domain/access';
import { task } from './entities/task';
import { visibleTasks } from './task-visibility';
import { holdsProjectRole, projectRole } from './project-roles';
import { taskProject } from './entities/task-project';

/** A project the caller may not see reads as not being there. */
export async function requireProject(
  db: NodePgDatabase,
  caller: Caller,
  id: string,
  need: AccessLevel = 'view',
) {
  const [row] = await db
    .select()
    .from(taskProject)
    .where(eq(taskProject.id, id))
    .limit(1);
  if (!row) throw new NotFoundException('Task project not found');
  const role = await projectRole(db, id, caller.userId);
  const level = accessLevel(row.visibility, role, caller);
  if (level === 'none') throw new NotFoundException('Task project not found');
  if (!allows(level, need))
    throw new ForbiddenException(
      'Your role in this project does not allow this',
    );
  return row;
}

export async function requireTask(
  db: NodePgDatabase,
  caller: Caller,
  id: string,
  need: AccessLevel = 'view',
) {
  const [row] = await db
    .select()
    .from(task)
    .where(and(eq(task.id, id), visibleTasks(caller)))
    .limit(1);
  if (!row) throw new NotFoundException('Task not found');
  // Being found is enough to view: the home project or one it is shown in let them in.
  if (need === 'view') return row;
  try {
    await requireProject(db, caller, row.projectId, need);
  } catch (e) {
    if (e instanceof NotFoundException)
      throw new ForbiddenException(
        'This task is shared with you to view, not to change',
      );
    throw e;
  }
  return row;
}

/** Letting a private project's task be seen from elsewhere widens who sees it, so only its managers may. */
export async function requireMayPublish(
  db: NodePgDatabase,
  caller: Caller,
  homeId: string,
) {
  const home = await requireProject(db, caller, homeId, 'edit');
  if (home.visibility === 'private')
    await requireProject(db, caller, homeId, 'manage');
}

/** The private projects to leave out of anything listed for this caller. */
export async function hiddenProjectIds(
  db: NodePgDatabase,
  caller: Caller,
): Promise<string[]> {
  if (seesEveryProject(caller)) return [];
  const rows = await db
    .select({ id: taskProject.id })
    .from(taskProject)
    .where(
      and(
        isGuest(caller) ? undefined : eq(taskProject.visibility, 'private'),
        not(holdsProjectRole(taskProject.id, caller.userId)),
      ),
    );
  return rows.map((r) => r.id);
}

/** Highest key number ever issued under a code; keys stay with tasks that moved to another project. */
export async function highestSequence(
  db: NodePgDatabase,
  code: string,
): Promise<number> {
  const [row] = await db
    .select({
      max: sql<number>`coalesce(max(substring(${task.taskKey} from '-([0-9]+)$')::integer), 0)`,
    })
    .from(task)
    .where(sql`${task.taskKey} like ${`${code}-%`}`);
  return Number(row?.max ?? 0);
}
