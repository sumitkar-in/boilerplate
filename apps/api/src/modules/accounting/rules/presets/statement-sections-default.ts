import type { AccountNature, StatementSection } from '@boilerplate/contracts';
import type { RuleFile } from '../../../../core/rules-runtime';

export interface StatementSectionsData {
  /** By group template code; a group without one inherits its parent's. */
  byGroup: Record<string, StatementSection>;
  /** Where a group lands when neither it nor any parent is placed, so every amount is in exactly one section. */
  fallback: Record<'income' | 'expense', StatementSection>;
  /** The sections each nature may be placed in. */
  allowed: Record<AccountNature, readonly StatementSection[]>;
}

export const STATEMENT_SECTIONS_PRESET: RuleFile<StatementSectionsData> = {
  code: 'accounting.statement-sections.group-tree',
  version: 1,
  effectiveFrom: '2000-01-01',
  verified: false,
  source: 'Planning default for a multi-step profit and loss, not advice',
  data: {
    byGroup: {
      revenue: 'revenue',
      'direct-income': 'revenue',
      'indirect-income': 'other_income',
      'cost-of-sales': 'cost_of_sales',
      'operating-expenses': 'operating_expense',
      'finance-costs': 'finance_cost',
      depreciation: 'operating_expense',
      'income-tax': 'tax',
    },
    fallback: { income: 'revenue', expense: 'operating_expense' },
    allowed: {
      income: ['revenue', 'other_income'],
      expense: ['cost_of_sales', 'operating_expense', 'finance_cost', 'tax'],
      asset: [],
      liability: [],
      equity: [],
    },
  },
};
