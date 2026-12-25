/**
 * Where each standard chart group lands in Tally's own predefined groups, by chart template code. A group not
 * listed keeps its name and is created under the nearest listed ancestor, or under its nature's default.
 */
export const TALLY_GROUP_BY_TEMPLATE: Record<string, string> = {
  capital: 'Capital Account',
  reserves: 'Reserves & Surplus',
  'lt-borrowings': 'Loans (Liability)',
  'current-liabilities': 'Current Liabilities',
  'trade-payables': 'Sundry Creditors',
  'duties-taxes': 'Duties & Taxes',
  provisions: 'Provisions',
  ppe: 'Fixed Assets',
  investments: 'Investments',
  'current-assets': 'Current Assets',
  inventory: 'Stock-in-Hand',
  'trade-receivables': 'Sundry Debtors',
  cash: 'Cash-in-Hand',
  bank: 'Bank Accounts',
  deposits: 'Deposits (Asset)',
  'loans-advances': 'Loans & Advances (Asset)',
  suspense: 'Suspense A/c',
  sales: 'Sales Accounts',
  'direct-income': 'Direct Incomes',
  'indirect-income': 'Indirect Incomes',
  purchases: 'Purchase Accounts',
  'direct-expenses': 'Direct Expenses',
  'operating-expenses': 'Indirect Expenses',
};

export const TALLY_GROUP_BY_NATURE: Record<string, string> = {
  asset: 'Current Assets',
  liability: 'Current Liabilities',
  equity: 'Capital Account',
  income: 'Indirect Incomes',
  expense: 'Indirect Expenses',
};

export const TALLY_VOUCHER_TYPES: Record<string, string> = {
  journal: 'Journal',
  payment: 'Payment',
  receipt: 'Receipt',
  contra: 'Contra',
  sales: 'Sales',
  purchase: 'Purchase',
  credit_note: 'Credit Note',
  debit_note: 'Debit Note',
};
