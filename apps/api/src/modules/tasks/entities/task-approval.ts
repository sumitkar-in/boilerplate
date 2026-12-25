import { pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const taskApproval = pgTable('task_approvals', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id').notNull(),
  fromStatus: varchar('from_status', { length: 32 }).notNull(),
  toStatus: varchar('to_status', { length: 32 }).notNull(),
  requestedBy: uuid('requested_by').notNull(),
  approvalRequestId: uuid('approval_request_id'),
  state: varchar('state', { length: 12 })
    .notNull()
    .default('pending')
    .$type<'pending' | 'applied' | 'rejected' | 'withdrawn' | 'stale'>(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
});
