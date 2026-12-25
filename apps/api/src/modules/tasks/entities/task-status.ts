import type {
  TaskStatusCategory,
  TaskStatusRequirement,
} from '@boilerplate/contracts';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const taskStatus = pgTable('task_statuses', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull(),
  key: varchar('key', { length: 32 }).notNull(),
  name: varchar('name', { length: 60 }).notNull(),
  category: varchar('category', { length: 16 })
    .notNull()
    .$type<TaskStatusCategory>(),
  position: integer('position').notNull().default(0),
  wipLimit: integer('wip_limit'),
  allowedTo: jsonb('allowed_to').$type<string[] | null>(),
  requiresApproval: boolean('requires_approval').notNull().default(false),
  requirements: jsonb('requirements')
    .notNull()
    .default([])
    .$type<TaskStatusRequirement[]>(),
});

export const taskStatusHistory = pgTable('task_status_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id').notNull(),
  projectId: uuid('project_id').notNull(),
  fromStatus: varchar('from_status', { length: 32 }),
  toStatus: varchar('to_status', { length: 32 }).notNull(),
  toCategory: varchar('to_category', { length: 16 })
    .notNull()
    .$type<TaskStatusCategory>(),
  changedBy: uuid('changed_by'),
  changedAt: timestamp('changed_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
