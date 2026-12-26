import {
  boolean,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const acLedger = pgTable('ac_ledgers', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  code: varchar('code', { length: 64 }).notNull(),
  nature: varchar('nature', { length: 16 }).notNull(),
  groupId: uuid('group_id').notNull(),
  isContra: boolean('is_contra').notNull().default(false),
  isSystem: boolean('is_system').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  description: varchar('description', { length: 500 }),
  gstApplicable: boolean('gst_applicable').notNull().default(false),
  tdsApplicable: boolean('tds_applicable').notNull().default(false),
  requiresCostCentre: boolean('requires_cost_centre').notNull().default(false),
  requiresBranch: boolean('requires_branch').notNull().default(false),
  defaultCostCentreId: uuid('default_cost_centre_id'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
