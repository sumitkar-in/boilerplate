import type { TaskGroupingKind } from '@boilerplate/contracts';
import { date, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const taskGrouping = pgTable('task_groupings', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull(),
  kind: varchar('kind', { length: 12 }).notNull().$type<TaskGroupingKind>(),
  name: varchar('name', { length: 80 }).notNull(),
  dueDate: date('due_date'),
  doneAt: timestamp('done_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
