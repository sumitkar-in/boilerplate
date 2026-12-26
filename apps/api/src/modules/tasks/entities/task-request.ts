import type { TaskRequestStatus } from '@boilerplate/contracts';
import { pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const taskRequest = pgTable('task_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  details: text('details').notNull().default(''),
  requesterUserId: uuid('requester_user_id'),
  requesterName: varchar('requester_name', { length: 255 }).notNull(),
  status: varchar('status', { length: 8 })
    .notNull()
    .default('new')
    .$type<TaskRequestStatus>(),
  note: varchar('note', { length: 500 }),
  taskId: uuid('task_id'),
  formId: uuid('form_id'),
  decisionDueAt: timestamp('decision_due_at', { withTimezone: true }),
  finishDueAt: timestamp('finish_due_at', { withTimezone: true }),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
