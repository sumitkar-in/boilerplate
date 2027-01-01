import { eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { task } from './entities/task';
import { taskViewer } from './entities/task-viewer';

/** Gives `to` the restriction of `from`, if it has one. */
export async function inheritRestriction(
  db: NodePgDatabase,
  from: string,
  to: string,
) {
  const [source] = await db
    .select({ restricted: task.restricted, createdBy: task.createdBy })
    .from(task)
    .where(eq(task.id, from));
  if (!source?.restricted) return;
  const people = await db
    .select({ userId: taskViewer.userId })
    .from(taskViewer)
    .where(eq(taskViewer.taskId, from));
  const ids = new Set(people.map((p) => p.userId));
  // The source's creator keeps sight of what was split off it.
  if (source.createdBy) ids.add(source.createdBy);
  await db.update(task).set({ restricted: true }).where(eq(task.id, to));
  if (ids.size)
    await db
      .insert(taskViewer)
      .values([...ids].map((userId) => ({ taskId: to, userId })))
      .onConflictDoNothing();
}

/**
 * Passes the restriction of `from`, if it has one, to `start` and everything below it. A task that already has its
 * own restriction keeps its own people, so nobody gains sight of it.
 */
export async function spreadRestriction(
  db: NodePgDatabase,
  from: string,
  start: string = from,
) {
  const seen = new Set<string>();
  let level = [start];
  while (level.length) {
    level.forEach((id) => seen.add(id));
    const rows = await db
      .select({ id: task.id, restricted: task.restricted })
      .from(task)
      .where(inArray(task.id, level));
    for (const row of rows)
      if (!row.restricted) await inheritRestriction(db, from, row.id);
    const children = await db
      .select({ id: task.id })
      .from(task)
      .where(inArray(task.parentId, level));
    level = children.map((c) => c.id).filter((id) => !seen.has(id));
  }
}
