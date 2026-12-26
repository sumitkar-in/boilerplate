import type { TaskProjectHealth } from '@boilerplate/contracts';
import { pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const taskProjectUpdate = pgTable('task_project_updates', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull(),
  health: varchar('health', { length: 10 })
    .notNull()
    .$type<TaskProjectHealth>(),
  body: text('body').notNull(),
  authorUserId: uuid('author_user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
