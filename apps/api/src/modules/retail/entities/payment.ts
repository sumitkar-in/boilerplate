import {
  bigint,
  boolean,
  char,
  date,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { GatewayProvider } from '../../../core/adapters/payment/payment.port';

const stamp = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();
const big = (name: string) => bigint(name, { mode: 'bigint' });

export const retailGatewayAccount = pgTable('retail_gateway_accounts', {
  provider: varchar('provider', { length: 16 })
    .$type<GatewayProvider>()
    .primaryKey(),
  isLive: boolean('is_live').notNull().default(false),
  keyId: varchar('key_id', { length: 128 }).notNull(),
  secretSealed: text('secret_sealed').notNull(),
  merchantId: varchar('merchant_id', { length: 64 }),
  modeId: uuid('mode_id').notNull(),
  isActive: boolean('is_active').notNull().default(false),
  updatedAt: stamp('updated_at'),
});

export type LinkState =
  | 'creating'
  | 'unknown'
  | 'pending'
  | 'paid'
  | 'posted'
  | 'mismatch'
  | 'expired'
  | 'cancelled'
  | 'failed'
  | 'test';

export const retailPaymentLink = pgTable('retail_payment_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  reference: varchar('reference', { length: 25 }).notNull(),
  provider: varchar('provider', { length: 16 })
    .$type<GatewayProvider>()
    .notNull(),
  providerId: varchar('provider_id', { length: 128 }),
  url: text('url'),
  billId: uuid('bill_id').notNull(),
  partyId: uuid('party_id').notNull(),
  branchId: uuid('branch_id'),
  currency: char('currency', { length: 3 }).notNull(),
  amountMinor: big('amount_minor').notNull(),
  status: varchar('status', { length: 16 }).$type<LinkState>().notNull(),
  paidMinor: big('paid_minor'),
  paidOn: date('paid_on', { mode: 'string' }),
  paymentId: varchar('payment_id', { length: 128 }),
  advanceId: uuid('advance_id'),
  isLive: boolean('is_live').notNull().default(false),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
  failure: varchar('failure', { length: 255 }),
  createdBy: uuid('created_by'),
  createdAt: stamp('created_at'),
  updatedAt: stamp('updated_at'),
});
