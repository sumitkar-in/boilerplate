import { pgTable, primaryKey, uuid } from 'drizzle-orm/pg-core';

export const taskProjectLink = pgTable(
  'task_project_links',
  {
    taskId: uuid('task_id').notNull(),
    projectId: uuid('project_id').notNull(),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.projectId] })],
);
