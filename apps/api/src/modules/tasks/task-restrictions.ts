import { eq } from 'drizzle-orm';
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
