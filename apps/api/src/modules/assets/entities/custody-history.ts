import { pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const assetsCustodyHistory = pgTable('assets_custody_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  assetId: uuid('asset_id').notNull(),
  fromEmployeeId: uuid('from_employee_id'),
  toEmployeeId: uuid('to_employee_id'),
  fromZoneId: uuid('from_zone_id'),
  toZoneId: uuid('to_zone_id'),
  changedBy: uuid('changed_by'),
  note: varchar('note', { length: 250 }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const assetsCustodyAcknowledgement = pgTable(
  'assets_custody_acknowledgements',
  {
    historyId: uuid('history_id').primaryKey(),
    acknowledgedBy: uuid('acknowledged_by').notNull(),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
);
