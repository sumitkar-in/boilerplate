import {
  bigint,
  boolean,
  char,
  date,
  integer,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { acTaxCode } from './tax-code';

/** Insert-only: a rate applies from `effectiveFrom` until a later row for the same code and component. */
export const acTaxRate = pgTable('ac_tax_rates', {
  id: uuid('id').primaryKey().defaultRandom(),
  taxCodeId: uuid('tax_code_id')
    .notNull()
    .references(() => acTaxCode.id),
  component: varchar('component', { length: 24 }).notNull(),
  label: varchar('label', { length: 64 }).notNull(),
  scope: varchar('scope', { length: 8 }).notNull(),
  rateBp: integer('rate_bp').notNull(),
  effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
  /** From this date the component has no rate (G-2). */
  retired: boolean('retired').notNull().default(false),
  verified: boolean('verified').notNull().default(false),
  source: varchar('source', { length: 255 }),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acPartyTaxProfile = pgTable('ac_party_tax_profiles', {
  partyId: uuid('party_id').primaryKey(),
  jurisdictionCode: varchar('jurisdiction_code', { length: 32 }).notNull(),
  isConsumer: boolean('is_consumer').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acTaxSettings = pgTable('ac_tax_settings', {
  id: boolean('id').primaryKey().default(true),
  jurisdictionCode: varchar('jurisdiction_code', { length: 32 }),
  /** Country whose jurisdiction list applies; null = free-text codes. */
  country: varchar('country', { length: 2 }),
  scheme: varchar('scheme', { length: 16 }).notNull().default('regular'),
  priceInclusiveDefault: boolean('price_inclusive_default')
    .notNull()
    .default(false),
  /** Null means the preset's rounding mode applies. */
  roundingMode: varchar('rounding_mode', { length: 16 }),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Whether input tax on a rate class can be claimed ('recoverable') or is a cost ('blocked'). */
export const acTaxCreditRule = pgTable('ac_tax_credit_rules', {
  rateClass: varchar('rate_class', { length: 16 }).primaryKey(),
  treatment: varchar('treatment', { length: 12 }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** The ledger a tax component posts to, per direction and treatment. */
export const acTaxLedgerMap = pgTable(
  'ac_tax_ledger_map',
  {
    direction: varchar('direction', { length: 8 }).notNull(),
    component: varchar('component', { length: 24 }).notNull(),
    treatment: varchar('treatment', { length: 12 }).notNull(),
    ledgerId: uuid('ledger_id').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.direction, t.component, t.treatment] })],
);

/** Append-only. One row per document item and component, posted with the voucher. */
export const acTaxLine = pgTable('ac_tax_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  voucherId: uuid('voucher_id').notNull(),
  itemNo: integer('item_no').notNull(),
  taxCodeId: uuid('tax_code_id').notNull(),
  rateId: uuid('rate_id').notNull(),
  component: varchar('component', { length: 24 }).notNull(),
  label: varchar('label', { length: 64 }).notNull(),
  rateBp: integer('rate_bp').notNull(),
  supply: varchar('supply', { length: 8 }).notNull(),
  direction: varchar('direction', { length: 8 }).notNull(),
  recoverable: varchar('recoverable', { length: 8 }).notNull(),
  roundingMode: varchar('rounding_mode', { length: 16 }),
  baseMinor: bigint('base_minor', { mode: 'bigint' }).notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  ledgerId: uuid('ledger_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
