import type { TaskFormQuestion } from '@boilerplate/contracts';
import {
  boolean,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const taskRequestForm = pgTable('task_request_forms', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull(),
  name: varchar('name', { length: 120 }).notNull(),
  intro: varchar('intro', { length: 2000 }).notNull().default(''),
  questions: jsonb('questions')
    .notNull()
    .default([])
    .$type<TaskFormQuestion[]>(),
  enabled: boolean('enabled').notNull().default(true),
  tokenHash: varchar('token_hash', { length: 64 }),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
