import type { HelpdeskKind, HelpdeskStatus } from '@boilerplate/contracts';
import {
  boolean,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const stamp = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const hrTicket = pgTable('hr_tickets', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  kind: varchar('kind', { length: 12 }).notNull().$type<HelpdeskKind>(),
  category: varchar('category', { length: 24 }).notNull(),
  subject: varchar('subject', { length: 200 }).notNull(),
  body: text('body').notNull(),
  status: varchar('status', { length: 12 })
    .notNull()
    .default('open')
    .$type<HelpdeskStatus>(),
  assigneeUserId: uuid('assignee_user_id'),
  createdAt: stamp('created_at'),
  updatedAt: stamp('updated_at'),
});

export const hrTicketReply = pgTable('hr_ticket_replies', {
  id: uuid('id').primaryKey().defaultRandom(),
  ticketId: uuid('ticket_id').notNull(),
  authorUserId: uuid('author_user_id').notNull(),
  body: text('body').notNull(),
  internal: boolean('internal').notNull().default(false),
  createdAt: stamp('created_at'),
});
