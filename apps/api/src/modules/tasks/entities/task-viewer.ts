import { pgTable, primaryKey, uuid } from 'drizzle-orm/pg-core';

/** Who else may open a restricted task. */
export const taskViewer = pgTable(
  'task_viewers',
  {
    taskId: uuid('task_id').notNull(),
    userId: uuid('user_id').notNull(),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.userId] })],
);
