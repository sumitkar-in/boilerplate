import {
  bigint,
  boolean,
  char,
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const minor = (name: string) => bigint(name, { mode: 'bigint' });

export const acWithholdingSection = pgTable('ac_withholding_sections', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 32 }).notNull(),
  name: varchar('name', { length: 128 }).notNull(),
  kind: varchar('kind', { length: 3 }).notNull(),
  lawRef: varchar('law_ref', { length: 64 }),
  rateBp: integer('rate_bp').notNull(),
  /** Charged instead when the party has given no PAN; null when the section has no such rule. */
  noPanRateBp: integer('no_pan_rate_bp'),
  /** The tax is rounded to a multiple of this: 100 is a whole rupee. */
  roundToMinor: minor('round_to_minor').notNull().default(1n),
  singleThresholdMinor: minor('single_threshold_minor'),
  annualThresholdMinor: minor('annual_threshold_minor'),
  excessOnly: boolean('excess_only').notNull().default(false),
  currency: char('currency', { length: 3 }).notNull(),
  ledgerId: uuid('ledger_id').notNull(),
  effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acWithholdingEntry = pgTable('ac_withholding_entries', {
  voucherId: uuid('voucher_id').primaryKey(),
  partyId: uuid('party_id').notNull(),
  sectionCode: varchar('section_code', { length: 32 }).notNull(),
  kind: varchar('kind', { length: 3 }).notNull(),
  entryDate: date('entry_date', { mode: 'string' }).notNull(),
  yearStart: date('year_start', { mode: 'string' }).notNull(),
  baseMinor: minor('base_minor').notNull(),
  rateBp: integer('rate_bp').notNull(),
  liableBaseMinor: minor('liable_base_minor').notNull(),
  amountMinor: minor('amount_minor').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  certificateId: uuid('certificate_id'),
  certificateBaseMinor: minor('certificate_base_minor').notNull().default(0n),
  /** Deducted when the money was paid ahead of a bill. */
  onAdvance: boolean('on_advance').notNull().default(false),
  /** Part of a later bill already counted by such an advance, so it is left out of `baseMinor`. */
  advanceOffsetMinor: minor('advance_offset_minor').notNull().default(0n),
});
