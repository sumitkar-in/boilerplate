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
import type { SalesDocumentKind, SalesFrequency } from '@boilerplate/contracts';

const big = (name: string) => bigint(name, { mode: 'bigint' });
const stamp = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();
const prefix = (name: string, value: string) =>
  varchar(name, { length: 8 }).notNull().default(value);

/** A line as it was agreed: the tax code is resolved, and null means "no tax". */
export interface StoredLine {
  itemId: string;
  sku: string;
  item: string;
  quantity: string;
  unitPriceMinor: string;
  discountMinor?: string;
  taxCodeId: string | null;
}

export const salesSettings = pgTable('sales_settings', {
  id: boolean('id').primaryKey().default(true),
  quotationPrefix: prefix('quotation_prefix', 'QT-'),
  proformaPrefix: prefix('proforma_prefix', 'PI-'),
  salesOrderPrefix: prefix('sales_order_prefix', 'SO-'),
  deliveryChallanPrefix: prefix('delivery_challan_prefix', 'DC-'),
  purchaseOrderPrefix: prefix('purchase_order_prefix', 'PO-'),
  codePadding: integer('code_padding').notNull().default(6),
  documentTerms: varchar('document_terms', { length: 2000 }),
  updatedAt: stamp('updated_at'),
});

export const salesDocument = pgTable('sales_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  approvalRequestId: uuid('approval_request_id'),
  kind: varchar('kind', { length: 20 }).$type<SalesDocumentKind>().notNull(),
  number: varchar('number', { length: 64 }).notNull(),
  documentDate: date('document_date', { mode: 'string' }).notNull(),
  validUntil: date('valid_until', { mode: 'string' }),
  partyId: uuid('party_id'),
  branchId: uuid('branch_id'),
  currency: char('currency', { length: 3 }).notNull(),
  subtotalMinor: big('subtotal_minor').notNull(),
  taxMinor: big('tax_minor').notNull(),
  totalMinor: big('total_minor').notNull(),
  billDiscountMinor: big('bill_discount_minor').notNull().default(0n),
  priceInclusive: boolean('price_inclusive').notNull().default(false),
  lines: jsonb('lines').$type<StoredLine[]>().notNull(),
  notes: varchar('notes', { length: 1000 }),
  status: varchar('status', { length: 10 }).notNull().default('open'),
  sourceId: uuid('source_id'),
  convertedToKind: varchar('converted_to_kind', { length: 20 }),
  convertedToId: uuid('converted_to_id'),
  createdBy: uuid('created_by'),
  createdAt: stamp('created_at'),
  updatedAt: stamp('updated_at'),
});

export const salesRecurring = pgTable('sales_recurring', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull(),
  partyId: uuid('party_id').notNull(),
  branchId: uuid('branch_id'),
  frequency: varchar('frequency', { length: 8 })
    .$type<SalesFrequency>()
    .notNull(),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  nextDate: date('next_date', { mode: 'string' }).notNull(),
  endDate: date('end_date', { mode: 'string' }),
  runs: integer('runs').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  lines: jsonb('lines').$type<StoredLine[]>().notNull(),
  priceInclusive: boolean('price_inclusive').notNull().default(false),
  lastBillId: uuid('last_bill_id'),
  lastError: varchar('last_error', { length: 500 }),
  createdBy: uuid('created_by').notNull(),
  createdAt: stamp('created_at'),
});
