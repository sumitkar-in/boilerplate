import type {
  AccountNature,
  PartyControlKind,
  SystemLedgerRole,
} from '@boilerplate/contracts';
import { RuleSet, type RuleFile } from '../../../../core/rules-runtime';

export type TemplateGroup = {
  code: string;
  name: string;
  nature: AccountNature;
  parent?: string;
};
export type TemplateLedger = {
  code: string;
  name: string;
  nature: AccountNature;
  group: string;
  /** Set on a system ledger that plays a role other features post to. */
  role?: SystemLedgerRole;
};
export interface ChartPresetData {
  /** Shown to the client as the name of what was installed. */
  template: string;
  groups: TemplateGroup[];
  ledgers: TemplateLedger[];
  /** The nature a ledger must have to play each role; checked when a tenant maps a role. */
  roleNatures: Record<SystemLedgerRole, AccountNature>;
  /** Where each party's own ledger goes: the control group (by template code) and how its code is built. */
  /** Where each bank account's own ledger goes and how its code is built. */
  bankAccount: { group: string; codeTemplate: string };
  partyControl: Record<
    PartyControlKind,
    { group: string; nature: AccountNature; codeTemplate: string }
  >;
}

/**
 * Default group-tree chart (docs/modules/ACCOUNTING.md section 3). Names are display text; codes are stable keys.
 * Planning default: a tenant's own adviser decides the final chart. Parents are listed before children.
 * The preset is immutable; installing it copies it into the tenant's own groups, ledgers and settings.
 */
export const CHART_PRESET: RuleFile<ChartPresetData> = {
  code: 'accounting.chart.group-tree',
  version: 1,
  effectiveFrom: '2000-01-01',
  verified: false,
  source: 'ACCOUNTING.md section 3; a planning default, not advice',
  data: {
    template: 'group-tree',
    roleNatures: {
      round_off: 'expense',
      suspense: 'asset',
      opening_balance: 'equity',
      retained_earnings: 'equity',
      fx_realised: 'expense',
      fx_unrealised: 'expense',
      fx_revaluation: 'asset',
      inventory: 'asset',
      stock_received_not_billed: 'liability',
      cost_of_goods_sold: 'expense',
      stock_consumption: 'expense',
      stock_adjustment: 'expense',
      stock_in_transit: 'asset',
    },
    bankAccount: { group: 'bank', codeTemplate: 'B-{code}' },
    partyControl: {
      receivable: {
        group: 'trade-receivables',
        nature: 'asset',
        codeTemplate: 'R-{code}',
      },
      payable: {
        group: 'trade-payables',
        nature: 'liability',
        codeTemplate: 'P-{code}',
      },
    },
    groups: [
      { code: 'capital', name: 'Capital and Equity', nature: 'equity' },
      {
        code: 'reserves',
        name: 'Reserves and Retained Earnings',
        nature: 'equity',
      },
      {
        code: 'lt-borrowings',
        name: 'Long-term Borrowings',
        nature: 'liability',
      },
      {
        code: 'current-liabilities',
        name: 'Current Liabilities',
        nature: 'liability',
      },
      {
        code: 'trade-payables',
        name: 'Trade Payables',
        nature: 'liability',
        parent: 'current-liabilities',
      },
      {
        code: 'duties-taxes',
        name: 'Duties and Taxes Payable',
        nature: 'liability',
        parent: 'current-liabilities',
      },
      {
        code: 'provisions',
        name: 'Provisions',
        nature: 'liability',
        parent: 'current-liabilities',
      },
      {
        code: 'employee-payables',
        name: 'Employee Payables',
        nature: 'liability',
        parent: 'current-liabilities',
      },
      {
        code: 'non-current-assets',
        name: 'Non-current Assets',
        nature: 'asset',
      },
      {
        code: 'ppe',
        name: 'Property, Plant and Equipment',
        nature: 'asset',
        parent: 'non-current-assets',
      },
      {
        code: 'intangibles',
        name: 'Intangibles',
        nature: 'asset',
        parent: 'non-current-assets',
      },
      {
        code: 'investments',
        name: 'Investments',
        nature: 'asset',
        parent: 'non-current-assets',
      },
      { code: 'current-assets', name: 'Current Assets', nature: 'asset' },
      {
        code: 'inventory',
        name: 'Inventory',
        nature: 'asset',
        parent: 'current-assets',
      },
      {
        code: 'trade-receivables',
        name: 'Trade Receivables',
        nature: 'asset',
        parent: 'current-assets',
      },
      { code: 'cash', name: 'Cash', nature: 'asset', parent: 'current-assets' },
      { code: 'bank', name: 'Bank', nature: 'asset', parent: 'current-assets' },
      {
        code: 'deposits',
        name: 'Deposits',
        nature: 'asset',
        parent: 'current-assets',
      },
      {
        code: 'loans-advances',
        name: 'Loans and Advances',
        nature: 'asset',
        parent: 'current-assets',
      },
      {
        code: 'tax-receivable',
        name: 'Tax Receivable',
        nature: 'asset',
        parent: 'current-assets',
      },
      { code: 'suspense', name: 'Suspense', nature: 'asset' },
      { code: 'revenue', name: 'Revenue', nature: 'income' },
      { code: 'sales', name: 'Sales', nature: 'income', parent: 'revenue' },
      {
        code: 'other-operating-income',
        name: 'Other Operating Income',
        nature: 'income',
        parent: 'revenue',
      },
      { code: 'direct-income', name: 'Direct Income', nature: 'income' },
      {
        code: 'indirect-income',
        name: 'Indirect and Other Income',
        nature: 'income',
      },
      { code: 'cost-of-sales', name: 'Cost of Sales', nature: 'expense' },
      {
        code: 'purchases',
        name: 'Purchases',
        nature: 'expense',
        parent: 'cost-of-sales',
      },
      {
        code: 'direct-expenses',
        name: 'Direct Expenses',
        nature: 'expense',
        parent: 'cost-of-sales',
      },
      {
        code: 'operating-expenses',
        name: 'Operating Expenses',
        nature: 'expense',
      },
      { code: 'finance-costs', name: 'Finance Costs', nature: 'expense' },
      {
        code: 'depreciation',
        name: 'Depreciation and Amortisation',
        nature: 'expense',
      },
      { code: 'income-tax', name: 'Income Tax Expense', nature: 'expense' },
    ],
    // System ledgers other features post to (flagged is_system; cannot be edited or deleted).
    ledgers: [
      {
        code: 'SYS-ROUND-OFF',
        role: 'round_off',
        name: 'Round-off',
        nature: 'expense',
        group: 'operating-expenses',
      },
      {
        code: 'SYS-FX-REALISED',
        role: 'fx_realised',
        name: 'FX Gain/Loss (realised)',
        nature: 'expense',
        group: 'finance-costs',
      },
      {
        code: 'SYS-FX-UNREALISED',
        role: 'fx_unrealised',
        name: 'FX Gain/Loss (unrealised)',
        nature: 'expense',
        group: 'finance-costs',
      },
      {
        code: 'SYS-FX-REVALUATION',
        role: 'fx_revaluation',
        name: 'Foreign bills revaluation',
        nature: 'asset',
        group: 'current-assets',
      },
      {
        code: 'SYS-SUSPENSE',
        role: 'suspense',
        name: 'Suspense',
        nature: 'asset',
        group: 'suspense',
      },
      {
        code: 'SYS-RETAINED-EARNINGS',
        role: 'retained_earnings',
        name: 'Retained Earnings',
        nature: 'equity',
        group: 'reserves',
      },
      {
        code: 'SYS-OPENING-BALANCE',
        role: 'opening_balance',
        name: 'Opening Balance Equity',
        nature: 'equity',
        group: 'capital',
      },
      {
        code: 'SYS-INVENTORY',
        role: 'inventory',
        name: 'Inventory',
        nature: 'asset',
        group: 'inventory',
      },
      {
        code: 'SYS-STOCK-NOT-BILLED',
        role: 'stock_received_not_billed',
        name: 'Stock received not billed',
        nature: 'liability',
        group: 'current-liabilities',
      },
      {
        code: 'SYS-COGS',
        role: 'cost_of_goods_sold',
        name: 'Cost of goods sold',
        nature: 'expense',
        group: 'cost-of-sales',
      },
      {
        code: 'SYS-STOCK-CONSUMED',
        role: 'stock_consumption',
        name: 'Stock consumed',
        nature: 'expense',
        group: 'operating-expenses',
      },
      {
        code: 'SYS-STOCK-ADJUSTMENT',
        role: 'stock_adjustment',
        name: 'Stock gain or loss',
        nature: 'expense',
        group: 'cost-of-sales',
      },
      {
        code: 'SYS-STOCK-IN-TRANSIT',
        role: 'stock_in_transit',
        name: 'Stock in transit',
        nature: 'asset',
        group: 'inventory',
      },
    ],
  },
};

export const CHART_PRESETS = new RuleSet([CHART_PRESET]);
