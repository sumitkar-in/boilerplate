import { sql } from 'drizzle-orm';
import {
  TASK_PRIORITIES,
  TASK_TYPES,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
} from '@boilerplate/contracts';
import {
  boolean,
  type AnyPgColumn,
  doublePrecision,
  integer,
  index,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
  text,
} from 'drizzle-orm/pg-core';
import { taskProject } from './task-project';
import { taskSprint } from './task-sprint';

export {
  TASK_PRIORITIES,
  TASK_TYPES,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
};

export const task = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    taskKey: varchar('task_key', { length: 32 }).notNull().unique(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => taskProject.id),
    sprintId: uuid('sprint_id').references(() => taskSprint.id, {
      onDelete: 'set null',
    }),
    title: varchar('title', { length: 255 }).notNull(),
    description: text('description').notNull().default(''),
    type: varchar('type', { length: 24 })
      .notNull()
      .default('task')
      .$type<TaskType>(),
    status: varchar('status', { length: 32 })
      .notNull()
      .default('todo')
      .$type<TaskStatus>(),
    priority: varchar('priority', { length: 24 })
      .notNull()
      .default('medium')
      .$type<TaskPriority>(),
    primaryAssigneeId: uuid('primary_assignee_id'),
    assigneeIds: jsonb('assignee_ids').notNull().default([]).$type<string[]>(),
    watcherIds: jsonb('watcher_ids').notNull().default([]).$type<string[]>(),
    labels: jsonb('labels').notNull().default([]).$type<string[]>(),
    customFields: jsonb('custom_fields')
      .notNull()
      .default({})
      .$type<Record<string, string>>(),
    startDate: timestamp('start_date', { withTimezone: true }),
    dueDate: timestamp('due_date', { withTimezone: true }),
    reporterId: uuid('reporter_id'),
    sectionId: uuid('section_id'),
    componentId: uuid('component_id'),
    categoryId: uuid('category_id'),
    milestoneId: uuid('milestone_id'),
    releaseId: uuid('release_id'),
    restricted: boolean('restricted').notNull().default(false),
    createdBy: uuid('created_by'),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    parentId: uuid('parent_id').references((): AnyPgColumn => task.id, {
      onDelete: 'set null',
    }),
    storyPoints: integer('story_points'),
    estimateMinutes: integer('estimate_minutes'),
    position: doublePrecision('position').notNull().default(0),
    /** Place in the backlog; new tasks go to the bottom. */
    backlogRank: doublePrecision('backlog_rank')
      .notNull()
      .default(sql`nextval('task_backlog_rank_seq')`),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    remindedAt: timestamp('reminded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('tasks_status_idx').on(table.status),
    index('tasks_project_id_idx').on(table.projectId),
    index('tasks_sprint_id_idx').on(table.sprintId),
    index('tasks_priority_idx').on(table.priority),
    index('tasks_type_idx').on(table.type),
    index('tasks_created_at_idx').on(table.createdAt.desc()),
  ],
);
