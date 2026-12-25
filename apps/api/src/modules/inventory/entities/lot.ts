import {
  bigint,
  boolean,
  char,
  date,
  jsonb,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const ivLotField = pgTable('iv_lot_fields', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 32 }).notNull(),
  label: varchar('label', { length: 100 }).notNull(),
  kind: varchar('kind', { length: 8 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** One batch, or one serial or IMEI unit, of one item. */
export const ivLot = pgTable('iv_lots', {
  id: uuid('id').primaryKey().defaultRandom(),
  itemId: uuid('item_id').notNull(),
  lotNo: varchar('lot_no', { length: 64 }).notNull(),
  /** The second IMEI of a dual SIM phone. */
  imei2: varchar('imei2', { length: 15 }),
  expiryDate: date('expiry_date', { mode: 'string' }),
  mfgDate: date('mfg_date', { mode: 'string' }),
  unitCostMinor: bigint('unit_cost_minor', { mode: 'bigint' }),
  salePriceMinor: bigint('sale_price_minor', { mode: 'bigint' }),
  attributes: jsonb('attributes')
    .$type<Record<string, string | number>>()
    .notNull()
    .default({}),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Stock of a lot per warehouse, kept by the move trigger. */
export const ivLotLevel = pgTable(
  'iv_lot_levels',
  {
    lotId: uuid('lot_id').notNull(),
    warehouseId: uuid('warehouse_id').notNull(),
    itemId: uuid('item_id').notNull(),
    qtyOnHand: bigint('qty_on_hand', { mode: 'bigint' }).notNull(),
    valueMinor: bigint('value_minor', { mode: 'bigint' }).notNull(),
    currency: char('currency', { length: 3 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.lotId, t.warehouseId] })],
);
