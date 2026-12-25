import {
  bigint,
  char,
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const retailPrice = pgTable('retail_prices', {
  id: uuid('id').primaryKey().defaultRandom(),
  itemId: uuid('item_id').notNull(),
  partyId: uuid('party_id'),
  groupId: uuid('group_id'),
  branchId: uuid('branch_id'),
  priceMinor: bigint('price_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  validFrom: date('valid_from').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const retailLoyalty = pgTable('retail_loyalty_ledger', {
  id: uuid('id').primaryKey().defaultRandom(),
  partyId: uuid('party_id').notNull(),
  billId: uuid('bill_id').notNull(),
  refId: uuid('ref_id').notNull(),
  kind: varchar('kind', { length: 8 })
    .$type<'earn' | 'redeem' | 'reverse' | 'restore'>()
    .notNull(),
  points: integer('points').notNull(),
  entryDate: date('entry_date').notNull(),
  expiresOn: date('expires_on'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
