import { NotFoundException } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { task } from './entities/task';
import { taskProject } from './entities/task-project';

export async function requireTask(db: NodePgDatabase, id: string) {
  const [row] = await db.select().from(task).where(eq(task.id, id)).limit(1);
  if (!row) throw new NotFoundException('Task not found');
  return row;
}

export async function requireProject(db: NodePgDatabase, id: string) {
  const [row] = await db
    .select()
    .from(taskProject)
    .where(eq(taskProject.id, id))
    .limit(1);
  if (!row) throw new NotFoundException('Task project not found');
  return row;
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
