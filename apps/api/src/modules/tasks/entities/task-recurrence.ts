import type { TaskRepeatFrequency } from '@boilerplate/contracts';
import {
  boolean,
  date,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { TaskContent } from '../domain/template';

export const taskRecurrence = pgTable('task_recurrences', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull(),
  content: jsonb('content').notNull().$type<TaskContent>(),
  frequency: varchar('frequency', { length: 8 })
    .notNull()
    .$type<TaskRepeatFrequency>(),
  every: integer('every').notNull(),
  startOn: date('start_on').notNull(),
  runs: integer('runs').notNull().default(0),
  nextOn: date('next_on').notNull(),
  dueInDays: integer('due_in_days'),
  active: boolean('active').notNull().default(true),
  createdBy: uuid('created_by').notNull(),
  lastError: varchar('last_error', { length: 255 }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
