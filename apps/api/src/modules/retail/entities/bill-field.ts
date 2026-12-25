import {
  boolean,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const BILL_FIELD_TYPES = ['text', 'number', 'date', 'select'] as const;
export type BillFieldType = (typeof BILL_FIELD_TYPES)[number];

export const retailBillField = pgTable('retail_bill_fields', {
  id: uuid('id').primaryKey().defaultRandom(),
  label: varchar('label', { length: 60 }).notNull(),
  type: varchar('type', { length: 8 })
    .$type<BillFieldType>()
    .notNull()
    .default('text'),
  options: jsonb('options').$type<string[]>().notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
