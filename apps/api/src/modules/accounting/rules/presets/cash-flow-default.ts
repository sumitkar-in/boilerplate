import type { CashFlowClass } from '@boilerplate/contracts';
import type { RuleFile } from '../../../../core/rules-runtime';

/**
 * Cash flow classes of the default chart, by group template code. A group without one inherits its parent's,
 * else the default by nature (domain/cash-flow.ts). Installed into the tenant's groups, which it may change.
 */
export const CASH_FLOW_PRESET: RuleFile<Record<string, CashFlowClass>> = {
  code: 'accounting.cash-flow.group-tree',
  version: 1,
  effectiveFrom: '2000-01-01',
  verified: false,
  source: 'Planning default for the indirect method, not advice',
  data: {
    cash: 'cash',
    bank: 'cash',
    'non-current-assets': 'investing',
    deposits: 'investing',
    capital: 'financing',
    reserves: 'financing',
    'lt-borrowings': 'financing',
  },
};
