import {
  date,
  numeric,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { GoalKind, GoalStatus } from '@boilerplate/contracts';

const stamp = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const pfGoal = pgTable('pf_goals', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  parentId: uuid('parent_id'),
  kind: varchar('kind', { length: 16 }).notNull().$type<GoalKind>(),
  title: varchar('title', { length: 200 }).notNull(),
  description: varchar('description', { length: 2000 }).notNull().default(''),
  unit: varchar('unit', { length: 24 }).notNull().default(''),
  startValue: numeric('start_value', { mode: 'number' }).notNull().default(0),
  targetValue: numeric('target_value', { mode: 'number' })
    .notNull()
    .default(100),
  currentValue: numeric('current_value', { mode: 'number' })
    .notNull()
    .default(0),
  weight: integer('weight').notNull().default(0),
  dueOn: date('due_on'),
  status: varchar('status', { length: 16 })
    .notNull()
    .default('active')
    .$type<GoalStatus>(),
  createdBy: uuid('created_by').notNull(),
  createdAt: stamp('created_at'),
  updatedAt: stamp('updated_at'),
});

export const pfGoalUpdate = pgTable('pf_goal_updates', {
  id: uuid('id').primaryKey().defaultRandom(),
  goalId: uuid('goal_id').notNull(),
  value: numeric('value', { mode: 'number' }).notNull(),
  note: varchar('note', { length: 1000 }).notNull().default(''),
  createdBy: uuid('created_by').notNull(),
  createdAt: stamp('created_at'),
});
