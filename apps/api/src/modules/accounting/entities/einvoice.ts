import {
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const acEinvoice = pgTable(
  'ac_einvoices',
  {
    voucherId: uuid('voucher_id').notNull(),
    docType: varchar('doc_type', { length: 10 }).notNull(),
    status: varchar('status', { length: 10 }).notNull(),
    reference: varchar('reference', { length: 128 }),
    ackNo: varchar('ack_no', { length: 64 }),
    signedQr: text('signed_qr'),
    validUpto: varchar('valid_upto', { length: 32 }),
    error: varchar('error', { length: 500 }),
    cancelReason: varchar('cancel_reason', { length: 2 }),
    cancelRemarks: varchar('cancel_remarks', { length: 100 }),
    transport: jsonb('transport').$type<Record<string, unknown>>(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.voucherId, t.docType] })],
);
