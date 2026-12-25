import type { TaskTimesheetEntry } from '@boilerplate/contracts';
import {
  date,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const taskTimer = pgTable('task_timers', {
  userId: uuid('user_id').primaryKey(),
  taskId: uuid('task_id').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const taskTimesheet = pgTable('task_timesheets', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  weekStart: date('week_start').notNull(),
  state: varchar('state', { length: 10 })
    .notNull()
    .default('submitted')
    .$type<'submitted' | 'approved' | 'rejected'>(),
  entries: jsonb('entries').notNull().$type<TaskTimesheetEntry[]>(),
  approvalRequestId: uuid('approval_request_id'),
  submittedAt: timestamp('submitted_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
});
