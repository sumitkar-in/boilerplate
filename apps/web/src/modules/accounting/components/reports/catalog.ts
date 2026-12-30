/**
 * Every report the accounting plan names, by category, with the page that shows it. A report with no page is
 * not built and is listed as such.
 */
export const REPORT_CATALOG: Array<{
  category: string;
  reports: Array<{ id: string; path?: string }>;
}> = [
  {
    category: "statements",
    reports: [
      { id: "trialBalance", path: "trial-balance" },
      { id: "profitLoss", path: "profit-loss" },
      { id: "balanceSheet", path: "balance-sheet" },
      { id: "cashFlow", path: "cash-flow" },
      { id: "branchProfit", path: "by-branch" },
      { id: "ratios", path: "ratios" },
    ],
  },
  {
    category: "books",
    reports: [
      { id: "dayBook", path: "day-book" },
      { id: "ledger", path: "ledger" },
      { id: "cashBook", path: "cash-book" },
      { id: "bankBook", path: "bank-book" },
      { id: "vouchers", path: "voucher-list" },
      { id: "journalRegister", path: "day-book?kind=journal" },
      { id: "paymentRegister", path: "day-book?kind=payment" },
      { id: "receiptRegister", path: "day-book?kind=receipt" },
      { id: "reconciliation", path: "reconciliation" },
    ],
  },
  {
    category: "trade",
    reports: [
      { id: "salesRegister", path: "sales-register" },
      { id: "purchaseRegister", path: "purchase-register" },
      { id: "creditNotes", path: "credit-notes" },
      { id: "debitNotes", path: "debit-notes" },
      { id: "receivables", path: "receivables" },
      { id: "payables", path: "payables" },
      { id: "ageing", path: "ageing" },
      { id: "expenses", path: "expenses" },
      { id: "income", path: "income" },
    ],
  },
  {
    category: "tax",
    reports: [
      { id: "gstOverview", path: "gst" },
      { id: "gstReturns", path: "gst-returns" },
      { id: "gstr2b", path: "gstr-2b" },
      { id: "itc", path: "itc" },
      { id: "msme", path: "msme" },
      { id: "withholding", path: "withholding" },
      { id: "tdsReturns", path: "tds-returns" },
    ],
  },
  {
    category: "management",
    reports: [
      { id: "budgetVariance", path: "budgets" },
      { id: "costCentres", path: "cost-centres" },
      { id: "pettyCash", path: "petty-cash" },
    ],
  },
];
