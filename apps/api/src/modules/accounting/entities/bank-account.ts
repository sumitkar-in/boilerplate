import type { BankAccountType } from '@boilerplate/contracts';
import {
  bigint,
  boolean,
  char,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/** A bank account and its own ledger. Only the last four digits of the account number are stored. */
export const acBankAccount = pgTable('ac_bank_accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 40 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  accountType: varchar('account_type', { length: 16 })
    .$type<BankAccountType>()
    .notNull(),
  bankName: varchar('bank_name', { length: 255 }).notNull(),
  bankBranch: varchar('bank_branch', { length: 255 }),
  ifsc: varchar('ifsc', { length: 11 }),
  accountLast4: char('account_last4', { length: 4 }).notNull(),
  overdraftLimitMinor: bigint('overdraft_limit_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  currency: char('currency', { length: 3 }).notNull(),
  ledgerId: uuid('ledger_id').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Branches allowed to post to an account; none means all. */
export const acBankAccountBranch = pgTable('ac_bank_account_branches', {
  bankAccountId: uuid('bank_account_id').notNull(),
  branchId: uuid('branch_id').notNull(),
});

export const acBankSettings = pgTable('ac_bank_settings', {
  id: boolean('id').primaryKey().default(true),
  groupId: uuid('group_id').notNull(),
  codeTemplate: varchar('code_template', { length: 32 }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
