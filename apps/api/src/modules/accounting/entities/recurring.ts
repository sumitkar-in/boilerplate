import type { RecurringFrequency, RecurringKind } from '@boilerplate/contracts';
import {
  boolean,
  date,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { VoucherDraftPayload } from './voucher-draft';

export const acRecurringTemplate = pgTable('ac_recurring_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 120 }).notNull(),
  kind: varchar('kind', { length: 16 }).$type<RecurringKind>().notNull(),
  payload: jsonb('payload').$type<VoucherDraftPayload>().notNull(),
  frequency: varchar('frequency', { length: 10 })
    .$type<RecurringFrequency>()
    .notNull(),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  endDate: date('end_date', { mode: 'string' }),
  nextDate: date('next_date', { mode: 'string' }),
  occurrences: integer('occurrences').notNull().default(0),
  autoPost: boolean('auto_post').notNull().default(false),
  paused: boolean('paused').notNull().default(false),
  lastError: text('last_error'),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acRecurringRun = pgTable('ac_recurring_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  templateId: uuid('template_id').notNull(),
  dueDate: date('due_date', { mode: 'string' }).notNull(),
  draftId: uuid('draft_id'),
  error: text('error'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
