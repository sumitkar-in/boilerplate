import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TaskContent } from './domain/template';
import { taskChecklistItem } from './entities/task-checklist-item';
import type { task } from './entities/task';

/** What is remembered of a task for making another like it. */
export async function contentOf(
  db: NodePgDatabase,
  source: typeof task.$inferSelect,
): Promise<TaskContent> {
  const items = await db
    .select({ title: taskChecklistItem.title })
    .from(taskChecklistItem)
    .where(eq(taskChecklistItem.taskId, source.id))
    .orderBy(asc(taskChecklistItem.createdAt));
  return {
    title: source.title,
    description: source.description,
    type: source.type,
    priority: source.priority,
    labels: source.labels,
    storyPoints: source.storyPoints,
    estimateMinutes: source.estimateMinutes,
    checklist: items.map((i) => i.title),
  };
}
