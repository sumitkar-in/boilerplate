import type { TaskTemplateKind } from '@boilerplate/contracts';
import { jsonb, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import type { ProjectContent, TaskContent } from '../domain/template';

export const taskTemplate = pgTable('task_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: varchar('kind', { length: 8 }).notNull().$type<TaskTemplateKind>(),
  name: varchar('name', { length: 120 }).notNull(),
  content: jsonb('content').notNull().$type<TaskContent | ProjectContent>(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
