import { date, integer, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';

export const lnRateRevision = pgTable('ln_rate_revisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull(),
  effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
  rateBp: integer('rate_bp').notNull(),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
