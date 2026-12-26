import type {
  TaskRuleAction,
  TaskRuleConditions,
  TaskRuleTrigger,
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

export const RUN_DETAIL_LENGTH = 300;

export const taskRule = pgTable('task_rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull(),
  name: varchar('name', { length: 80 }).notNull(),
  trigger: varchar('trigger', { length: 20 })
    .notNull()
    .$type<TaskRuleTrigger>(),
  triggerStatus: varchar('trigger_status', { length: 32 }),
  triggerHours: integer('trigger_hours'),
  conditions: jsonb('conditions')
    .notNull()
    .default({})
    .$type<TaskRuleConditions>(),
  actions: jsonb('actions').notNull().$type<TaskRuleAction[]>(),
  ownerUserId: uuid('owner_user_id').notNull(),
  enabled: boolean('enabled').notNull().default(true),
  turn: integer('turn').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const taskRuleRun = pgTable('task_rule_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  ruleId: uuid('rule_id').notNull(),
  taskId: uuid('task_id').notNull(),
  runKey: varchar('run_key', { length: 120 }).notNull(),
  outcome: varchar('outcome', { length: 10 })
    .notNull()
    .default('done')
    .$type<'done' | 'refused' | 'skipped'>(),
  detail: varchar('detail', { length: RUN_DETAIL_LENGTH }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
