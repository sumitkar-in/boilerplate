import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  accessLevel,
  allows,
  seesEveryProject,
  type AccessLevel,
  type Caller,
} from './domain/access';
import { task } from './entities/task';
import { visibleTasks } from './task-visibility';
import { taskProjectMember } from './entities/task-project-member';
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
  const [member] = await db
    .select({ role: taskProjectMember.role })
    .from(taskProjectMember)
    .where(
      and(
        eq(taskProjectMember.projectId, id),
        eq(taskProjectMember.userId, caller.userId),
      ),
    );
  const level = accessLevel(row.visibility, member?.role, caller);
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
  try {
    await requireProject(db, caller, row.projectId, need);
  } catch (e) {
    if (e instanceof NotFoundException)
      throw new NotFoundException('Task not found');
    throw e;
  }
  return row;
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
        eq(taskProject.visibility, 'private'),
        sql`not exists (select 1 from ${taskProjectMember} where ${taskProjectMember.projectId} = ${taskProject.id} and ${taskProjectMember.userId} = ${caller.userId})`,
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
