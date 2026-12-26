import {
  bigint,
  char,
  date,
  integer,
  numeric,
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
  assetType: varchar('asset_type', { length: 32 })
    .notNull()
    .default('tangible_fixed'),
  categoryId: uuid('category_id').notNull(),
  subCategoryId: uuid('sub_category_id'),
  branchId: uuid('branch_id'),
  zoneId: uuid('zone_id'),
  uomCode: varchar('uom_code', { length: 16 }).notNull().default('nos'),
  condition: varchar('condition', { length: 16 })
    .notNull()
    .default('excellent'),
  ownershipType: varchar('ownership_type', { length: 16 })
    .notNull()
    .default('owned'),
  brand: varchar('brand', { length: 100 }),
  model: varchar('model', { length: 100 }),
  serialNumber: varchar('serial_number', { length: 128 }),
  warrantyExpiryDate: date('warranty_expiry_date', { mode: 'string' }),
  custodianEmployeeId: uuid('custodian_employee_id'),
  latitude: numeric('latitude', { precision: 9, scale: 6 }),
  longitude: numeric('longitude', { precision: 9, scale: 6 }),
  description: varchar('description', { length: 250 }),
  purchaseDate: date('purchase_date', { mode: 'string' }).notNull(),
  purchasePriceMinor: bigint('purchase_price_minor', {
    mode: 'bigint',
  }).notNull(),
  startDate: date('start_date', { mode: 'string' }),
  costMinor: bigint('cost_minor', { mode: 'bigint' }).notNull(),
  salvageMinor: bigint('salvage_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  vendorPartyId: uuid('vendor_party_id'),
  purchaseOrderNo: varchar('purchase_order_no', { length: 64 }),
  invoiceNo: varchar('invoice_no', { length: 64 }),
  invoiceDate: date('invoice_date', { mode: 'string' }),
  currency: char('currency', { length: 3 }).notNull(),
  method: varchar('method', { length: 3 }).notNull(),
  lifeMonths: integer('life_months'),
  rateBp: integer('rate_bp'),
  depreciatedMinor: bigint('depreciated_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  depreciatedThrough: date('depreciated_through', { mode: 'string' }),
  /** Straight line starts again from here, with this much already written off, after an impairment. */
  rebasedFrom: date('rebased_from', { mode: 'string' }),
  rebasedMinor: bigint('rebased_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  status: varchar('status', { length: 10 }).notNull().default('draft'),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const assetsSettings = pgTable('assets_settings', {
  depreciationApproval: boolean('depreciation_approval')
    .notNull()
    .default(false),
  id: boolean('id').primaryKey().default(true),
  gainLossLedgerId: uuid('gain_loss_ledger_id'),
  roundingMode: varchar('rounding_mode', { length: 12 })
    .notNull()
    .default('HALF_UP'),
  autoGenerateId: boolean('auto_generate_id').notNull().default(true),
  idPrefix: varchar('id_prefix', { length: 16 }).notNull().default('ASCH'),
  idPadding: integer('id_padding').notNull().default(6),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** A run waiting for a second person; posted only while it still books what was approved. */
export const assetsRunRequest = pgTable('assets_run_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  periodEnd: date('period_end', { mode: 'string' }).notNull(),
  fingerprint: char('fingerprint', { length: 64 }).notNull(),
  approvalRequestId: uuid('approval_request_id').notNull(),
  runId: uuid('run_id'),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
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

export const assetsRunReversal = pgTable('assets_run_reversals', {
  runId: uuid('run_id').primaryKey(),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Dated facts about an asset after it entered service. */
export const assetsEvent = pgTable('assets_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  assetId: uuid('asset_id').notNull(),
  kind: varchar('kind', { length: 16 }).notNull(),
  eventDate: date('event_date', { mode: 'string' }).notNull(),
  note: varchar('note', { length: 250 }),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }),
  currency: char('currency', { length: 3 }).notNull(),
  voucherId: uuid('voucher_id'),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
