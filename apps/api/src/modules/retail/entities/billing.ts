import {
  bigint,
  boolean,
  char,
  date,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const big = (name: string) => bigint(name, { mode: 'bigint' });
const stamp = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const retailSeries = pgTable('retail_series', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 32 }).notNull(),
  name: varchar('name', { length: 100 }).notNull(),
  prefix: varchar('prefix', { length: 12 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: stamp('created_at'),
});

export const retailCoupon = pgTable('retail_coupons', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 32 }).notNull(),
  kind: varchar('kind', { length: 8 }).$type<'percent' | 'amount'>().notNull(),
  valueBp: integer('value_bp').notNull().default(0),
  valueMinor: big('value_minor').notNull().default(0n),
  minBillMinor: big('min_bill_minor').notNull().default(0n),
  validFrom: date('valid_from', { mode: 'string' }),
  validTo: date('valid_to', { mode: 'string' }),
  maxUses: integer('max_uses'),
  usedCount: integer('used_count').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: stamp('created_at'),
});

export const retailBillDraft = pgTable('retail_bill_drafts', {
  id: uuid('id').primaryKey().defaultRandom(),
  label: varchar('label', { length: 100 }).notNull(),
  branchId: uuid('branch_id'),
  partyId: uuid('party_id'),
  replacesBillId: uuid('replaces_bill_id'),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  createdBy: uuid('created_by'),
  createdAt: stamp('created_at'),
  updatedAt: stamp('updated_at'),
});

export const retailAdvance = pgTable('retail_advances', {
  id: uuid('id').primaryKey().defaultRandom(),
  number: varchar('number', { length: 64 }).notNull(),
  advanceDate: date('advance_date', { mode: 'string' }).notNull(),
  partyId: uuid('party_id').notNull(),
  branchId: uuid('branch_id'),
  modeId: uuid('mode_id').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  amountMinor: big('amount_minor').notNull(),
  voucherId: uuid('voucher_id').notNull(),
  note: varchar('note', { length: 500 }),
  reference: varchar('reference', { length: 64 }),
  idempotencyKey: varchar('idempotency_key', { length: 100 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  registerSessionId: uuid('register_session_id'),
  createdBy: uuid('created_by'),
  createdAt: stamp('created_at'),
});
