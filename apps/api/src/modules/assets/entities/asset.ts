import {
  bigint,
  char,
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
  boolean,
} from 'drizzle-orm/pg-core';

export const assetsAsset = pgTable('assets_assets', {
  id: uuid('id').primaryKey().defaultRandom(),
  assetNo: varchar('asset_no', { length: 64 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  categoryId: uuid('category_id').notNull(),
  branchId: uuid('branch_id'),
  purchaseDate: date('purchase_date', { mode: 'string' }).notNull(),
  startDate: date('start_date', { mode: 'string' }),
  costMinor: bigint('cost_minor', { mode: 'bigint' }).notNull(),
  salvageMinor: bigint('salvage_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  currency: char('currency', { length: 3 }).notNull(),
  method: varchar('method', { length: 3 }).notNull(),
  lifeMonths: integer('life_months'),
  rateBp: integer('rate_bp'),
  depreciatedMinor: bigint('depreciated_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  depreciatedThrough: date('depreciated_through', { mode: 'string' }),
  status: varchar('status', { length: 10 }).notNull().default('draft'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const assetsSettings = pgTable('assets_settings', {
  id: boolean('id').primaryKey().default(true),
  gainLossLedgerId: uuid('gain_loss_ledger_id'),
  roundingMode: varchar('rounding_mode', { length: 12 })
    .notNull()
    .default('HALF_UP'),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const assetsRun = pgTable('assets_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  periodEnd: date('period_end', { mode: 'string' }).notNull(),
  totalMinor: bigint('total_minor', { mode: 'bigint' }).notNull(),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const assetsDepreciation = pgTable('assets_depreciation', {
  id: uuid('id').primaryKey().defaultRandom(),
  runId: uuid('run_id').notNull(),
  assetId: uuid('asset_id').notNull(),
  fromDate: date('from_date', { mode: 'string' }).notNull(),
  toDate: date('to_date', { mode: 'string' }).notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  bookValueAfterMinor: bigint('book_value_after_minor', {
    mode: 'bigint',
  }).notNull(),
  voucherId: uuid('voucher_id').notNull(),
});

export const assetsDisposal = pgTable('assets_disposals', {
  id: uuid('id').primaryKey().defaultRandom(),
  assetId: uuid('asset_id').notNull(),
  method: varchar('method', { length: 10 }).notNull(),
  disposedOn: date('disposed_on', { mode: 'string' }).notNull(),
  proceedsMinor: bigint('proceeds_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  catchupMinor: bigint('catchup_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  bookValueMinor: bigint('book_value_minor', { mode: 'bigint' }).notNull(),
  gainLossMinor: bigint('gain_loss_minor', { mode: 'bigint' }).notNull(),
  voucherId: uuid('voucher_id').notNull(),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
