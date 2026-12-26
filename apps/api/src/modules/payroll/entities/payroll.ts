import type { PayrollWageCategory } from '@boilerplate/contracts';
import {
  primaryKey,
  bigint,
  boolean,
  char,
  date,
  integer,
  numeric,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const stamp = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const prSettings = pgTable('pr_settings', {
  id: boolean('id').primaryKey().default(true),
  roundingMode: varchar('rounding_mode', { length: 12 })
    .notNull()
    .default('HALF_UP'),
  tdsRegime: varchar('tds_regime', { length: 3 }).notNull().default('new'),
  fyStartMonth: integer('fy_start_month').notNull().default(4),
  rulePack: varchar('rule_pack', { length: 32 }).notNull().default('india'),
  ptState: varchar('pt_state', { length: 8 }).notNull().default('WB'),
  separateApprover: boolean('separate_approver').notNull().default(true),
  netPayableLedgerId: uuid('net_payable_ledger_id'),
  loanRecoveryLedgerId: uuid('loan_recovery_ledger_id'),
  advanceLedgerId: uuid('advance_ledger_id'),
  weeklyPayPercent: integer('weekly_pay_percent').notNull().default(80),
  advanceMaxInstalments: integer('advance_max_instalments')
    .notNull()
    .default(12),
  proofCutoffMonth: integer('proof_cutoff_month'),
  employerTan: varchar('employer_tan', { length: 10 }),
  employerPan: varchar('employer_pan', { length: 10 }),
  complianceAlertEmails: jsonb('compliance_alert_emails')
    .$type<string[]>()
    .notNull()
    .default([]),
  complianceAlertDays: integer('compliance_alert_days').notNull().default(7),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const prComponent = pgTable('pr_components', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 32 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  kind: varchar('kind', { length: 10 }).notNull(),
  calc: varchar('calc', { length: 10 }).notNull(),
  formula: varchar('formula', { length: 500 }),
  statutory: varchar('statutory', { length: 16 }),
  tags: text('tags').array().notNull().default([]),
  taxable: boolean('taxable').notNull().default(false),
  countsInGross: boolean('counts_in_gross').notNull().default(false),
  prorate: boolean('prorate').notNull().default(true),
  expenseLedgerId: uuid('expense_ledger_id'),
  payableLedgerId: uuid('payable_ledger_id'),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: stamp(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const prStructure = pgTable('pr_structures', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 32 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: stamp(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const prStructureLine = pgTable('pr_structure_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  structureId: uuid('structure_id').notNull(),
  componentId: uuid('component_id').notNull(),
});

export const prStructureDefault = pgTable('pr_structure_defaults', {
  id: uuid('id').primaryKey().defaultRandom(),
  scope: varchar('scope', { length: 12 }).notNull(),
  scopeId: uuid('scope_id').notNull(),
  structureId: uuid('structure_id').notNull(),
  effectiveFrom: date('effective_from').notNull(),
});

export const prAssignment = pgTable('pr_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  structureId: uuid('structure_id').notNull(),
  effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
  previousId: uuid('previous_id'),
  increaseMinor: bigint('increase_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  currency: char('currency', { length: 3 }).notNull(),
  tdsRegime: varchar('tds_regime', { length: 3 }),
  wageCategory: varchar('wage_category', {
    length: 16,
  }).$type<PayrollWageCategory>(),
  payBasis: varchar('pay_basis', { length: 7 })
    .notNull()
    .default('monthly')
    .$type<'monthly' | 'daily' | 'hourly'>(),
  ptState: varchar('pt_state', { length: 8 }),
  payFrequency: varchar('pay_frequency', { length: 7 })
    .notNull()
    .default('monthly')
    .$type<'monthly' | 'weekly'>(),
  pensionExempt: boolean('pension_exempt').notNull().default(false),
  createdBy: uuid('created_by'),
  createdAt: stamp(),
});

export const prEncashmentPayment = pgTable('pr_encashment_payments', {
  leaveEntryId: uuid('leave_entry_id').primaryKey(),
  runId: uuid('run_id'),
  note: varchar('note', { length: 500 }),
  createdBy: uuid('created_by'),
  employeeId: uuid('employee_id').notNull(),
  units: integer('units').notNull(),
  createdAt: stamp(),
});

export const prPayslipHold = pgTable('pr_payslip_holds', {
  payslipId: uuid('payslip_id').primaryKey(),
  reason: varchar('reason', { length: 500 }).notNull(),
  heldBy: uuid('held_by').notNull(),
  heldAt: timestamp('held_at', { withTimezone: true }).notNull().defaultNow(),
  releaseNote: varchar('release_note', { length: 500 }),
  releasedBy: uuid('released_by'),
  releasedAt: timestamp('released_at', { withTimezone: true }),
});

export const prPaymentBatch = pgTable('pr_payment_batches', {
  id: uuid('id').primaryKey().defaultRandom(),
  runId: uuid('run_id').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const prPaymentItem = pgTable('pr_payment_items', {
  payslipId: uuid('payslip_id').primaryKey(),
  batchId: uuid('batch_id').notNull(),
});

export const prAssignmentValue = pgTable('pr_assignment_values', {
  id: uuid('id').primaryKey().defaultRandom(),
  assignmentId: uuid('assignment_id').notNull(),
  componentId: uuid('component_id').notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
});

export const prRulePack = pgTable('pr_rule_packs', {
  id: uuid('id').primaryKey().defaultRandom(),
  pack: varchar('pack', { length: 32 }).notNull(),
  key: varchar('key', { length: 32 }).notNull(),
  value: jsonb('value').notNull(),
  effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
  verified: boolean('verified').notNull().default(false),
  source: varchar('source', { length: 255 }),
  createdAt: stamp(),
});

export const prRun = pgTable('pr_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  month: char('month', { length: 7 }).notNull(),
  kind: varchar('kind', { length: 13 }).notNull().default('regular'),
  supplementsRunId: uuid('supplements_run_id'),
  /** Set for a settlement. */
  employeeId: uuid('employee_id'),
  leavingDate: date('leaving_date'),
  status: varchar('status', { length: 8 }).notNull().default('draft'),
  currency: char('currency', { length: 3 }).notNull(),
  roundingMode: varchar('rounding_mode', { length: 12 }).notNull(),
  ruleSnapshot: jsonb('rule_snapshot').notNull().default({}),
  totalGrossMinor: bigint('total_gross_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  totalNetMinor: bigint('total_net_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  totalEmployerMinor: bigint('total_employer_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  preparedBy: uuid('prepared_by'),
  preparedAt: timestamp('prepared_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  approvedBy: uuid('approved_by'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  lockedAt: timestamp('locked_at', { withTimezone: true }),
  voucherId: uuid('voucher_id'),
  createdAt: stamp(),
});

export const prPayslip = pgTable('pr_payslips', {
  id: uuid('id').primaryKey().defaultRandom(),
  runId: uuid('run_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  entityId: uuid('entity_id'),
  employeeCode: varchar('employee_code', { length: 32 }).notNull().default(''),
  employeeName: varchar('employee_name', { length: 255 }).notNull().default(''),
  currency: char('currency', { length: 3 }).notNull(),
  unpaidDays: numeric('unpaid_days', { precision: 6, scale: 3, mode: 'number' })
    .notNull()
    .default(0),
  activeDays: integer('active_days').notNull().default(0),
  payableDays: numeric('payable_days', {
    precision: 6,
    scale: 3,
    mode: 'number',
  })
    .notNull()
    .default(0),
  grossMinor: bigint('gross_minor', { mode: 'bigint' }).notNull().default(0n),
  deductionsMinor: bigint('deductions_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  employerMinor: bigint('employer_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  netMinor: bigint('net_minor', { mode: 'bigint' }).notNull().default(0n),
  oneOffTaxableMinor: bigint('one_off_taxable_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  inputs: jsonb('inputs')
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  taxableMinor: bigint('taxable_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  tdsMinor: bigint('tds_minor', { mode: 'bigint' }).notNull().default(0n),
  warnings: jsonb('warnings').notNull().default([]),
});

export const prRunLine = pgTable('pr_run_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  payslipId: uuid('payslip_id').notNull(),
  componentCode: varchar('component_code', { length: 32 }).notNull(),
  componentName: varchar('component_name', { length: 255 }).notNull(),
  source: varchar('source', { length: 9 })
    .notNull()
    .default('component')
    .$type<'component' | 'computed' | 'one_off'>(),
  kind: varchar('kind', { length: 10 }).notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  expenseLedgerId: uuid('expense_ledger_id'),
  payableLedgerId: uuid('payable_ledger_id'),
});

export const prAdjustment = pgTable('pr_adjustments', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  kind: varchar('kind', { length: 16 }).notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  reason: varchar('reason', { length: 500 }).notNull(),
  month: char('month', { length: 7 }).notNull(),
  taxable: boolean('taxable').notNull().default(true),
  expenseLedgerId: uuid('expense_ledger_id'),
  payableLedgerId: uuid('payable_ledger_id'),
  appliedRunId: uuid('applied_run_id'),
  source: varchar('source', { length: 16 }),
  sourceId: varchar('source_id', { length: 96 }),
  createdBy: uuid('created_by'),
  createdAt: stamp(),
  /** Set when the document that raised it is reversed: kept, never applied. */
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
});

export const prLoanRecovery = pgTable('pr_loan_recoveries', {
  id: uuid('id').primaryKey().defaultRandom(),
  runId: uuid('run_id').notNull(),
  payslipId: uuid('payslip_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  loanAccountId: uuid('loan_account_id').notNull(),
  loanAccountNo: varchar('loan_account_no', { length: 64 }).notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  /** The part of `amountMinor` that was not yet due. */
  prepayMinor: bigint('prepay_minor', { mode: 'bigint' }).notNull().default(0n),
  currency: char('currency', { length: 3 }).notNull(),
  appliedAt: timestamp('applied_at', { withTimezone: true }),
});

export const prPayslipNotice = pgTable('pr_payslip_notices', {
  payslipId: uuid('payslip_id').primaryKey(),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
});

export const prComplianceReminder = pgTable(
  'pr_compliance_reminders',
  {
    code: varchar('code', { length: 8 }).notNull(),
    month: char('month', { length: 7 }).notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.code, t.month] })],
);
