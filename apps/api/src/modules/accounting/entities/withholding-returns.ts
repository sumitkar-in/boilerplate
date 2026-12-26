import {
  bigint,
  char,
  date,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const minor = (name: string) => bigint(name, { mode: 'bigint' }).notNull();

export const acPartyPan = pgTable('ac_party_pan', {
  partyId: uuid('party_id').primaryKey(),
  panSealed: text('pan_sealed').notNull(),
  panMasked: varchar('pan_masked', { length: 10 }).notNull(),
  payeeType: varchar('payee_type', { length: 16 }).notNull(),
  updatedBy: uuid('updated_by').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acWithholdingCertificate = pgTable('ac_withholding_certificates', {
  id: uuid('id').primaryKey().defaultRandom(),
  partyId: uuid('party_id').notNull(),
  sectionCode: varchar('section_code', { length: 32 }).notNull(),
  reference: varchar('reference', { length: 64 }).notNull(),
  rateBp: integer('rate_bp').notNull(),
  validFrom: date('valid_from', { mode: 'string' }).notNull(),
  validTo: date('valid_to', { mode: 'string' }).notNull(),
  limitMinor: minor('limit_minor'),
  currency: char('currency', { length: 3 }).notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acTaxChallan = pgTable('ac_tax_challans', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: varchar('kind', { length: 3 }).notNull(),
  challanNo: varchar('challan_no', { length: 32 }).notNull(),
  bankCode: varchar('bank_code', { length: 16 }),
  paidOn: date('paid_on', { mode: 'string' }).notNull(),
  taxMinor: minor('tax_minor'),
  interestMinor: minor('interest_minor'),
  lateFeeMinor: minor('late_fee_minor'),
  currency: char('currency', { length: 3 }).notNull(),
  draftId: uuid('draft_id').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acTaxChallanEntry = pgTable(
  'ac_tax_challan_entries',
  {
    challanId: uuid('challan_id').notNull(),
    voucherId: uuid('voucher_id').notNull(),
  },
  (t) => [primaryKey({ columns: [t.challanId, t.voucherId] })],
);

export const acWithholdingIssued = pgTable(
  'ac_withholding_issued',
  {
    partyId: uuid('party_id').notNull(),
    kind: varchar('kind', { length: 3 }).notNull(),
    yearStart: date('year_start', { mode: 'string' }).notNull(),
    quarter: smallint('quarter').notNull(),
    issuedOn: date('issued_on', { mode: 'string' }).notNull(),
    reference: varchar('reference', { length: 64 }),
    recordedBy: uuid('recorded_by').notNull(),
  },
  (t) => [primaryKey({ columns: [t.partyId, t.kind, t.yearStart, t.quarter] })],
);
