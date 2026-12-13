import {
  bigint,
  char,
  date,
  integer,
  pgTable,
  smallint,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const acBankStatement = pgTable('ac_bank_statements', {
  id: uuid('id').primaryKey().defaultRandom(),
  bankAccountId: uuid('bank_account_id').notNull(),
  fromDate: date('from_date', { mode: 'string' }).notNull(),
  toDate: date('to_date', { mode: 'string' }).notNull(),
  openingMinor: bigint('opening_minor', { mode: 'bigint' }).notNull(),
  closingMinor: bigint('closing_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acBankStatementLine = pgTable('ac_bank_statement_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  statementId: uuid('statement_id').notNull(),
  bankAccountId: uuid('bank_account_id').notNull(),
  lineNo: integer('line_no').notNull(),
  lineDate: date('line_date', { mode: 'string' }).notNull(),
  description: varchar('description', { length: 500 }).notNull().default(''),
  reference: varchar('reference', { length: 100 }).notNull().default(''),
  /** Positive is money in: a debit on the bank ledger. */
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
});

/** Append-only; a row with `reversalOfId` undoes the one it points at. */
export const acBankMatch = pgTable('ac_bank_matches', {
  id: uuid('id').primaryKey().defaultRandom(),
  statementLineId: uuid('statement_line_id').notNull(),
  voucherId: uuid('voucher_id').notNull(),
  lineNo: smallint('line_no').notNull(),
  batchKey: varchar('batch_key', { length: 160 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  reversalOfId: uuid('reversal_of_id'),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
