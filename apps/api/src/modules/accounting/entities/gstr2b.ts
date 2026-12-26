import {
  bigint,
  boolean,
  char,
  date,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const amount = (name: string) => bigint(name, { mode: 'bigint' }).notNull();

export const acGstr2bLine = pgTable('ac_gstr2b_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  gstin: varchar('gstin', { length: 15 }).notNull(),
  period: char('period', { length: 7 }).notNull(),
  supplierGstin: varchar('supplier_gstin', { length: 15 }).notNull(),
  documentType: varchar('document_type', { length: 16 }).notNull(),
  documentNo: varchar('document_no', { length: 64 }).notNull(),
  documentKey: varchar('document_key', { length: 64 }).notNull(),
  documentDate: date('document_date', { mode: 'string' }).notNull(),
  taxableMinor: amount('taxable_minor'),
  igstMinor: amount('igst_minor'),
  cgstMinor: amount('cgst_minor'),
  sgstMinor: amount('sgst_minor'),
  cessMinor: amount('cess_minor'),
  itcAvailable: boolean('itc_available').notNull().default(true),
  currency: char('currency', { length: 3 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
