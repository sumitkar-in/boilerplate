import type { TaskLinkType } from '@boilerplate/contracts';
import {
  boolean,
  date,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { task } from './task';
import { taskProject } from './task-project';

const taskRef = (name: string) =>
  uuid(name)
    .notNull()
    .references(() => task.id, { onDelete: 'cascade' });

const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const taskLink = pgTable('task_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  sourceTaskId: taskRef('source_task_id'),
  targetTaskId: taskRef('target_task_id'),
  type: varchar('type', { length: 16 }).notNull().$type<TaskLinkType>(),
  createdAt: createdAt(),
});

export const taskTimeLog = pgTable('task_time_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: taskRef('task_id'),
  userId: uuid('user_id').notNull(),
  minutes: integer('minutes').notNull(),
  note: text('note').notNull().default(''),
  spentOn: date('spent_on').notNull(),
  billable: boolean('billable').notNull().default(false),
  createdAt: createdAt(),
});

export const taskAttachment = pgTable('task_attachments', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: taskRef('task_id'),
  fileName: varchar('file_name', { length: 255 }).notNull(),
  contentType: varchar('content_type', { length: 127 }).notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  storageKey: text('storage_key').notNull(),
  uploadedBy: uuid('uploaded_by'),
  createdAt: createdAt(),
});

export const taskProjectStar = pgTable(
  'task_project_stars',
  {
    userId: uuid('user_id').notNull(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => taskProject.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.projectId] })],
);
