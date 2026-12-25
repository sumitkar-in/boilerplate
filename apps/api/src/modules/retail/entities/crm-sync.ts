import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

const when = (name: string) => timestamp(name, { withTimezone: true });

export const retailCrmSync = pgTable('retail_crm_sync', {
  id: boolean('id').primaryKey().default(true),
  tokenEnc: text('token_enc').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  syncedThrough: when('synced_through'),
  lastRunAt: when('last_run_at'),
  lastSent: integer('last_sent').notNull().default(0),
  lastError: varchar('last_error', { length: 500 }),
  updatedAt: when('updated_at').notNull().defaultNow(),
});
