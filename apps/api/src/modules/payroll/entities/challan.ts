import {
  bigint,
  char,
  date,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const prTdsChallan = pgTable('pr_tds_challans', {
  id: uuid('id').primaryKey().defaultRandom(),
  entityId: uuid('entity_id'),
  bsrCode: varchar('bsr_code', { length: 7 }).notNull(),
  serial: varchar('serial', { length: 5 }).notNull(),
  depositedOn: date('deposited_on').notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const prChallanAllocation = pgTable(
  'pr_challan_allocations',
  {
    challanId: uuid('challan_id').notNull(),
    month: varchar('month', { length: 7 }).notNull(),
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
    currency: char('currency', { length: 3 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.challanId, t.month] })],
);

export const prCompanyTax = pgTable('pr_company_tax', {
  entityId: uuid('entity_id').primaryKey(),
  tan: varchar('tan', { length: 10 }).notNull(),
});
