import {
  bigint,
  boolean,
  char,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const stamp = (name: string) => timestamp(name, { withTimezone: true });
const big = (name: string) => bigint(name, { mode: 'bigint' });

export const retailTerminal = pgTable('retail_terminals', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 64 }).notNull(),
  branchId: uuid('branch_id'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: stamp('created_at').notNull().defaultNow(),
});

export const retailRegisterSession = pgTable('retail_register_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  till: varchar('till', { length: 64 }).notNull(),
  terminalId: uuid('terminal_id'),
  branchId: uuid('branch_id'),
  modeId: uuid('mode_id').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  openingMinor: big('opening_minor').notNull(),
  openedBy: uuid('opened_by').notNull(),
  openedAt: stamp('opened_at').notNull().defaultNow(),
  closedBy: uuid('closed_by'),
  closedAt: stamp('closed_at'),
  expectedMinor: big('expected_minor'),
  countedMinor: big('counted_minor'),
  differenceVoucherId: uuid('difference_voucher_id'),
  note: varchar('note', { length: 500 }),
});

export const retailRegisterMovement = pgTable('retail_register_movements', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id').notNull(),
  direction: varchar('direction', { length: 3 })
    .$type<'in' | 'out'>()
    .notNull(),
  amountMinor: big('amount_minor').notNull(),
  ledgerId: uuid('ledger_id').notNull(),
  reason: varchar('reason', { length: 255 }).notNull(),
  voucherId: uuid('voucher_id').notNull(),
  idempotencyKey: varchar('idempotency_key', { length: 100 }).notNull(),
  createdBy: uuid('created_by'),
  createdAt: stamp('created_at').notNull().defaultNow(),
});
