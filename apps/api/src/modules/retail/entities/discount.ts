import {
  bigint,
  char,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const stamp = (name: string) => timestamp(name, { withTimezone: true });

export const retailDiscountApproval = pgTable('retail_discount_approvals', {
  id: uuid('id').primaryKey().defaultRandom(),
  billHash: varchar('bill_hash', { length: 64 }).notNull(),
  discountBp: integer('discount_bp').notNull(),
  totalMinor: bigint('total_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  requestedBy: uuid('requested_by').notNull(),
  approvedBy: uuid('approved_by'),
  expiresAt: stamp('expires_at'),
  usedAt: stamp('used_at'),
  createdAt: stamp('created_at').notNull().defaultNow(),
});
