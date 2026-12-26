import type { ApprovalKind } from '@boilerplate/contracts';
import {
  bigint,
  boolean,
  char,
  date,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/** Append-only: rows are never updated or deleted (DB triggers, see migrations/0003_vouchers.sql). */
export const acVoucher = pgTable('ac_vouchers', {
  id: uuid('id').primaryKey().defaultRandom(),
  voucherTypeId: uuid('voucher_type_id').notNull(),
  seriesId: uuid('series_id').notNull(),
  periodKey: varchar('period_key', { length: 16 }).notNull().default(''),
  numberValue: bigint('number_value', { mode: 'bigint' }).notNull(),
  number: varchar('number', { length: 64 }).notNull(),
  voucherDate: date('voucher_date', { mode: 'string' }).notNull(),
  narration: varchar('narration', { length: 1000 }).notNull().default(''),
  currency: char('currency', { length: 3 }).notNull(),
  totalMinor: bigint('total_minor', { mode: 'bigint' }).notNull(),
  idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  reversalOfId: uuid('reversal_of_id'),
  reference: varchar('reference', { length: 64 }),
  instrumentNo: varchar('instrument_no', { length: 32 }),
  instrumentDate: date('instrument_date', { mode: 'string' }),
  sourceType: varchar('source_type', { length: 64 }),
  sourceId: varchar('source_id', { length: 128 }),
  branchId: uuid('branch_id'), // ADR 0091: no foreign key, validated through BranchesService
  /** A year-end closing journal: left out of profit and loss, kept in the balance sheet (ADR 0099). */
  isClosing: boolean('is_closing').notNull().default(false),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acVoucherLine = pgTable('ac_voucher_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  voucherId: uuid('voucher_id').notNull(),
  lineNo: smallint('line_no').notNull(),
  ledgerId: uuid('ledger_id').notNull(),
  debitMinor: bigint('debit_minor', { mode: 'bigint' }).notNull().default(0n),
  creditMinor: bigint('credit_minor', { mode: 'bigint' }).notNull().default(0n),
  currency: char('currency', { length: 3 }).notNull(),
  narration: varchar('narration', { length: 255 }).notNull().default(''),
});

export const acSettings = pgTable('ac_settings', {
  id: boolean('id').primaryKey().default(true),
  baseCurrency: char('base_currency', { length: 3 }),
  lockedThrough: date('locked_through', { mode: 'string' }),
  ageingEdges: integer('ageing_edges').array(),
  backdateDays: integer('backdate_days'),
  lockApprovalRequired: boolean('lock_approval_required')
    .notNull()
    .default(false),
  costCentreNatures: text('cost_centre_natures').array(),
  fiscalYearStartMonth: smallint('fiscal_year_start_month')
    .notNull()
    .default(1),
  defaultSalesLedgerId: uuid('default_sales_ledger_id'),
  defaultPurchaseLedgerId: uuid('default_purchase_ledger_id'),
  defaultCashLedgerId: uuid('default_cash_ledger_id'),
  defaultBankLedgerId: uuid('default_bank_ledger_id'),
  defaultBranchId: uuid('default_branch_id'),
  badDebtLedgerId: uuid('bad_debt_ledger_id'),
  cashDifferenceLedgerId: uuid('cash_difference_ledger_id'),
  provisionRatesBp: integer('provision_rates_bp').array(),
  provisionExpenseLedgerId: uuid('provision_expense_ledger_id'),
  provisionLedgerId: uuid('provision_ledger_id'),
  bankMatchDays: integer('bank_match_days').notNull().default(3),
  reminderDays: integer('reminder_days').array().notNull().default([]),
  blockNegativeCash: boolean('block_negative_cash').notNull().default(false),
  printTitle: varchar('print_title', { length: 120 }),
  printFooter: varchar('print_footer', { length: 500 }),
  printTerms: varchar('print_terms', { length: 2000 }),
  draftApprovalKinds: text('draft_approval_kinds')
    .array()
    .$type<ApprovalKind[]>()
    .notNull()
    .default([]),
  /** A removal of kinds waiting for a second person (ADR 0128). */
  draftApprovalPending: jsonb('draft_approval_pending').$type<{
    requestId: string;
    subjectId: string;
    kinds: ApprovalKind[];
  }>(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
