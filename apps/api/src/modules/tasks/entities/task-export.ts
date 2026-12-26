import type {
  TaskExportFormat,
  TaskRepeatFrequency,
} from '@boilerplate/contracts';
import {
  date,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const taskExportSchedule = pgTable('task_export_schedules', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  projectId: uuid('project_id'),
  format: varchar('format', { length: 4 }).notNull().$type<TaskExportFormat>(),
  frequency: varchar('frequency', { length: 8 })
    .notNull()
    .$type<TaskRepeatFrequency>(),
  startOn: date('start_on').notNull(),
  nextOn: date('next_on').notNull(),
  runCount: integer('run_count').notNull().default(0),
  createdAt: createdAt(),
});

export const taskExportRun = pgTable('task_export_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  scheduleId: uuid('schedule_id').notNull(),
  storageKey: text('storage_key'),
  fileName: varchar('file_name', { length: 120 }),
  rowCount: integer('row_count').notNull().default(0),
  error: varchar('error', { length: 300 }),
  createdAt: createdAt(),
});
