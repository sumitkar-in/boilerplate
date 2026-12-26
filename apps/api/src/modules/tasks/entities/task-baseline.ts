import { jsonb, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export type BaselineEntry = {
  taskId: string;
  startDate: string | null;
  dueDate: string | null;
};

export const taskBaseline = pgTable('task_baselines', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull(),
  name: varchar('name', { length: 80 }).notNull(),
  entries: jsonb('entries').notNull().$type<BaselineEntry[]>(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
