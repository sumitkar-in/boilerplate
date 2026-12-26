import { date, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const acReportSchedule = pgTable('ac_report_schedules', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  resource: varchar('resource', { length: 32 }).notNull(),
  frequency: varchar('frequency', { length: 8 }).notNull(),
  format: varchar('format', { length: 4 }).notNull(),
  /** The last day of the period already mailed. */
  sentTo: date('sent_to', { mode: 'string' }),
  lastError: varchar('last_error', { length: 200 }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
