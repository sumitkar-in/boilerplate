import type { TaskSlaBreach } from '@boilerplate/contracts';
import {
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const taskSlaPolicy = pgTable('task_sla_policies', {
  projectId: uuid('project_id').primaryKey(),
  decisionHours: integer('decision_hours'),
  finishHours: integer('finish_hours'),
});

export const taskSlaBreach = pgTable('task_sla_breaches', {
  id: uuid('id').primaryKey().defaultRandom(),
  requestId: uuid('request_id').notNull(),
  kind: varchar('kind', { length: 8 }).notNull().$type<TaskSlaBreach>(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
