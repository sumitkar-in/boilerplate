import {
  boolean,
  integer,
  pgTable,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

export const lnSettings = pgTable('ln_settings', {
  id: boolean('id').primaryKey().default(true),
  roundingMode: varchar('rounding_mode', { length: 12 })
    .notNull()
    .default('HALF_UP'),
  defaultPenaltyBp: integer('default_penalty_bp').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
