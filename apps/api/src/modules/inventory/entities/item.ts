import {
  bigint,
  boolean,
  customType,
  date,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/** A bigint column read and written as a decimal string, so a price goes to JSON as it is. */
const minorString = customType<{ data: string; driverData: string }>({
  dataType: () => 'bigint',
});

export const ivItem = pgTable('iv_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  sku: varchar('sku', { length: 64 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  alias: varchar('alias', { length: 255 }),
  barcode: varchar('barcode', { length: 64 }),
  kind: varchar('kind', { length: 16 }).notNull(),
  categoryId: uuid('category_id'),
  baseUomId: uuid('base_uom_id').notNull(),
  hsnCodeId: uuid('hsn_code_id'),
  reorderLevel: minorString('reorder_level'),
  reorderQty: minorString('reorder_qty'),
  /** Default price when buying and selling, in minor units of the inventory currency. */
  purchasePriceMinor: minorString('purchase_price_minor'),
  salePriceMinor: minorString('sale_price_minor'),
  tracking: varchar('tracking', { length: 8 }).notNull().default('none'),
  hasExpiry: boolean('has_expiry').notNull().default(false),
  isStocked: boolean('is_stocked').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const ivItemTaxCode = pgTable('iv_item_tax_codes', {
  id: uuid('id').primaryKey().defaultRandom(),
  itemId: uuid('item_id').notNull(),
  taxCodeId: uuid('tax_code_id'),
  priceIncludesTax: boolean('price_includes_tax').notNull().default(false),
  effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
  effectiveTo: date('effective_to', { mode: 'string' }),
  changedBy: uuid('changed_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const ivUomConversion = pgTable('iv_uom_conversions', {
  id: uuid('id').primaryKey().defaultRandom(),
  itemId: uuid('item_id').notNull(),
  fromUomId: uuid('from_uom_id').notNull(),
  toUomId: uuid('to_uom_id').notNull(),
  numerator: bigint('numerator', { mode: 'bigint' }).notNull(),
  denominator: bigint('denominator', { mode: 'bigint' }).notNull(),
  effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
  changedBy: uuid('changed_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
