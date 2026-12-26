import { integer, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';

export const acBillReminder = pgTable('ac_bill_reminders', {
  billId: uuid('bill_id').notNull(),
  stageDays: integer('stage_days').notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
});
