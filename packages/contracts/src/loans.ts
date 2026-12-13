export const LOANS_FEATURE_KEY = "loans";

export const LOANS_RESOURCES = ["products", "accounts", "events", "reports", "settings"] as const;
export type LoansResource = (typeof LOANS_RESOURCES)[number];

/** `post` disburses, repays, prepays or accrues: all of it posts to the books, so admins only. */
export const LOANS_ACTIONS = ["read", "create", "update", "delete", "post"] as const;
export type LoansAction = (typeof LOANS_ACTIONS)[number];

/** `loans:<resource>:<action>` */
export const loansPermission = (resource: LoansResource, action: LoansAction) =>
  `loans:${resource}:${action}` as const;

export const LOANS_ROLE_PERMISSIONS = {
  admin: ["loans:*"],
  member: LOANS_RESOURCES.map((r) => loansPermission(r, "read")),
  viewer: LOANS_RESOURCES.map((r) => loansPermission(r, "read")),
} as const;

export const LOAN_PRODUCT_KINDS = [
  "loan_taken",
  "loan_given",
  "mortgage",
  "deposit_fixed",
  "deposit_recurring",
] as const;
export type LoanProductKind = (typeof LOAN_PRODUCT_KINDS)[number];

/** Who the other side is. Borrowing is from a bank or the market; lending is to an employee or another party. */
export const LOAN_COUNTERPARTY_TYPES = ["bank", "market", "employee", "other"] as const;
export type LoanCounterpartyType = (typeof LOAN_COUNTERPARTY_TYPES)[number];
/** Which counterparties each kind allows: we borrow from banks and the market, and lend to employees and others. */
export const LOAN_KIND_COUNTERPARTIES: Record<LoanProductKind, readonly LoanCounterpartyType[]> = {
  loan_taken: ["bank", "market", "other"],
  mortgage: ["bank", "market", "other"],
  loan_given: ["employee", "other"],
  deposit_fixed: ["bank", "other"],
  deposit_recurring: ["bank", "other"],
};

export const LOAN_METHODS = ["emi", "flat", "interest_only"] as const;
export const LOAN_DAY_COUNTS = ["30_360", "act_365", "act_360"] as const;
export const LOAN_ACCOUNT_STATUSES = ["draft", "active", "closed"] as const;
export type LoanAccountStatus = (typeof LOAN_ACCOUNT_STATUSES)[number];

export const LOAN_EVENT_TYPES = [
  "disbursal",
  "repayment",
  "prepayment",
  "accrual",
  "penalty",
  "closure",
] as const;
export type LoanEventType = (typeof LOAN_EVENT_TYPES)[number];

/** Outbox event names other modules may listen to. */
export const LOAN_EVENTS = {
  disbursed: "loans.account.disbursed",
  repaid: "loans.account.repaid",
} as const;
