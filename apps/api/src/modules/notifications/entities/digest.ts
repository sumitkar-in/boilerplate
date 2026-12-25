import { date, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const digest = pgTable('nt_digests', {
  userId: uuid('user_id').primaryKey(),
  frequency: varchar('frequency', { length: 10 }).notNull(),
  lastPeriod: date('last_period'),
  lastSentAt: timestamp('last_sent_at', { withTimezone: true }),
});
