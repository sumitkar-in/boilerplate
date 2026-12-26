import {
  bigint,
  char,
  date,
  jsonb,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/** Minor units by head, as strings. */
export type HeadAmounts = Record<string, string>;

export const acGstSettlement = pgTable('ac_gst_settlements', {
  id: uuid('id').primaryKey().defaultRandom(),
  gstin: varchar('gstin', { length: 15 }).notNull(),
  period: char('period', { length: 7 }).notNull(),
  liability: jsonb('liability').$type<HeadAmounts>().notNull(),
  reverseCharge: jsonb('reverse_charge').$type<HeadAmounts>().notNull(),
  creditUsed: jsonb('credit_used').$type<HeadAmounts>().notNull(),
  cashMinor: bigint('cash_minor', { mode: 'bigint' }).notNull(),
  chargesMinor: bigint('charges_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  draftId: uuid('draft_id').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acGstFiling = pgTable(
  'ac_gst_filings',
  {
    gstin: varchar('gstin', { length: 15 }).notNull(),
    period: char('period', { length: 7 }).notNull(),
    returnType: varchar('return_type', { length: 8 }).notNull(),
    filedOn: date('filed_on', { mode: 'string' }).notNull(),
    reference: varchar('reference', { length: 64 }),
    recordedBy: uuid('recorded_by').notNull(),
    recordedAt: timestamp('recorded_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.gstin, t.period, t.returnType] })],
);
