export const ACCOUNTING_FEATURE_KEY = "accounting";

/**
 * Every resource the accounting module exposes. A new resource needs a core role migration for existing
 * tenants (0013 added the tax ones); the role-migrations spec checks the migrations against these grants.
 */
export const ACCOUNTING_RESOURCES = [
  "groups",
  "ledgers",
  "voucher-types",
  "vouchers",
  "periods",
  "parties",
  "bills",
  "tax-codes",
  "tax-rates",
  "tax-settings",
  "tax-profiles",
  "tax-lines",
  "bank-accounts",
  "reconciliations",
  "reports",
  "cost-centres",
  "voucher-drafts",
  "attachments",
  "comments",
] as const;
export type AccountingResource = (typeof ACCOUNTING_RESOURCES)[number];

/**
 * `reverse` is separate from `create`: members may post vouchers, only admins may reverse one. `approve` is
 * separate from `update`: it decides another person's period lock change (ADR 0093).
 */
export const ACCOUNTING_ACTIONS = [
  "read",
  "create",
  "update",
  "delete",
  "reverse",
  "approve",
] as const;
export type AccountingAction = (typeof ACCOUNTING_ACTIONS)[number];

/** `accounting:<resource>:<action>` */
export const accountingPermission = (
  resource: AccountingResource,
  action: AccountingAction,
) => `accounting:${resource}:${action}` as const;

/**
 * Financial controls stay with admins: chart structure, voucher types, period locks and banking set-up.
 * Members read everything and may post vouchers (corrections are reversals, never edits or deletes).
 */
export const ACCOUNTING_ROLE_PERMISSIONS = {
  admin: ["accounting:*"],
  member: [
    ...ACCOUNTING_RESOURCES.map((r) => accountingPermission(r, "read")),
    accountingPermission("vouchers", "create"),
    accountingPermission("voucher-drafts", "create"),
    accountingPermission("voucher-drafts", "update"),
    accountingPermission("voucher-drafts", "delete"),
    accountingPermission("attachments", "create"),
    accountingPermission("attachments", "delete"),
    accountingPermission("comments", "create"),
    accountingPermission("parties", "create"),
    accountingPermission("parties", "update"),
  ],
  viewer: ACCOUNTING_RESOURCES.map((r) => accountingPermission(r, "read")),
} as const;

export const ACCOUNT_NATURES = [
  "asset",
  "liability",
  "equity",
  "income",
  "expense",
] as const;
export type AccountNature = (typeof ACCOUNT_NATURES)[number];

/** What a system ledger is for. Code asks for a role; the tenant's settings say which ledger plays it. */
export const SYSTEM_LEDGER_ROLES = [
  "round_off",
  "suspense",
  "opening_balance",
  "retained_earnings",
  "fx_realised",
  "fx_unrealised",
  // What open foreign bills are worth above or below the books at a period end (ADR 0145).
  "fx_revaluation",
  // Stock journals (ADR 0098): the stock asset and the counter side of each stock document type.
  "inventory",
  "stock_received_not_billed",
  "cost_of_goods_sold",
  "stock_consumption",
  "stock_adjustment",
  "stock_in_transit",
] as const;
export type SystemLedgerRole = (typeof SYSTEM_LEDGER_ROLES)[number];

/** The two party sub-ledgers: what a customer owes, and what a vendor is owed. */
export const PARTY_CONTROL_KINDS = ["receivable", "payable"] as const;
export type PartyControlKind = (typeof PARTY_CONTROL_KINDS)[number];

export const BANK_ACCOUNT_TYPES = [
  "current",
  "savings",
  "overdraft",
  "cash_credit",
] as const;
export type BankAccountType = (typeof BANK_ACCOUNT_TYPES)[number];

/** Which part of the cash flow statement a group's movement belongs to; `cash` groups are the cash itself. */
export const CASH_FLOW_CLASSES = [
  "cash",
  "operating",
  "investing",
  "financing",
] as const;
export type CashFlowClass = (typeof CASH_FLOW_CLASSES)[number];

/** Natures whose normal balance is a debit; the rest are credit-normal. */
export const DEBIT_NORMAL_NATURES: readonly AccountNature[] = [
  "asset",
  "expense",
];

/** A party is a customer, a vendor or both; the kind decides which sub-ledgers it owns. */
export const PARTY_KINDS = ["customer", "vendor", "both"] as const;
export type PartyKind = (typeof PARTY_KINDS)[number];

/** Party fields that identify a person or business: never written to logs or audit metadata. */
export const PARTY_PII_FIELDS = [
  "email",
  "phone",
  "taxId",
  "contactPerson",
  "address",
  "city",
  "postalCode",
] as const;

/** How a party is registered for tax. Whether each needs a tax id is rule data, not code. */
export const PARTY_REGISTRATION_TYPES = [
  "regular",
  "composition",
  "unregistered",
  "special_zone",
  "export",
] as const;
export type PartyRegistrationType = (typeof PARTY_REGISTRATION_TYPES)[number];

/** The size a supplier is registered as under the MSME law. */
export const MSME_CLASSES = ["micro", "small", "medium"] as const;
export type MsmeClass = (typeof MSME_CLASSES)[number];

export const VOUCHER_KINDS = [
  "journal",
  "payment",
  "receipt",
  "contra",
  "sales",
  "purchase",
  "credit_note",
  "debit_note",
] as const;
export type VoucherKind = (typeof VOUCHER_KINDS)[number];

/** How a numbering series resets its counter. */
export const SERIES_RESET_POLICIES = [
  "never",
  "calendar-year",
  "fiscal-year",
  "monthly",
] as const;
export type SeriesResetPolicy = (typeof SERIES_RESET_POLICIES)[number];

/** What a period lock change request asks for (ADR 0093). */
export const LOCK_REQUEST_KINDS = [
  "set_through",
  "lock_range",
  "unlock_range",
  "disable_approval",
] as const;
export type LockRequestKind = (typeof LOCK_REQUEST_KINDS)[number];

export const LOCK_REQUEST_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "cancelled",
] as const;
export type LockRequestStatus = (typeof LOCK_REQUEST_STATUSES)[number];

/** Manual voucher kinds that can be saved as a draft and put through approval (ADR 0128). */
export const VOUCHER_DRAFT_KINDS = [
  "journal",
  "payment",
  "receipt",
  "contra",
] as const;
export type VoucherDraftKind = (typeof VOUCHER_DRAFT_KINDS)[number];

/** Drafts that hold a whole document rather than ledger lines. A write-off always needs a second person. */
export const DOCUMENT_DRAFT_KINDS = [
  "credit_note",
  "debit_note",
  "write_off",
  "expense",
  "income",
  "sales",
  "purchase",
  "reversal",
] as const;
export type DocumentDraftKind = (typeof DOCUMENT_DRAFT_KINDS)[number];
export type DraftKind = VoucherDraftKind | DocumentDraftKind;

/** The kinds an administrator can put under approval. */
export const APPROVAL_KINDS = [
  ...VOUCHER_DRAFT_KINDS,
  "credit_note",
  "debit_note",
  "expense",
  "income",
  "sales",
  "purchase",
  "reversal",
] as const;
export type ApprovalKind = (typeof APPROVAL_KINDS)[number];

export const VOUCHER_DRAFT_STATUSES = [
  "draft",
  "submitted",
  "rejected",
  /** Approved, but the books refused it (a period locked meanwhile): edit and submit again. */
  "failed",
  "posted",
  "cancelled",
] as const;
export type VoucherDraftStatus = (typeof VOUCHER_DRAFT_STATUSES)[number];

/** Approval subjects (core/approvals) that accounting owns. */
export const VOUCHER_DRAFT_SUBJECT = "accounting.voucher-draft";
export const DRAFT_APPROVAL_SUBJECT = "accounting.draft-approval";

/** What a supporting document can be attached to, and the file types accepted. */
export const ATTACHMENT_SUBJECTS = ["voucher", "voucher-draft"] as const;
export type AttachmentSubject = (typeof ATTACHMENT_SUBJECTS)[number];
export const ATTACHMENT_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
] as const;
export type AttachmentMimeType = (typeof ATTACHMENT_MIME_TYPES)[number];

/** Actions on many drafts at once; each draft is handled on its own and reports its own outcome. */
export const VOUCHER_DRAFT_BULK_ACTIONS = ["submit", "post", "cancel"] as const;
export type VoucherDraftBulkAction =
  (typeof VOUCHER_DRAFT_BULK_ACTIONS)[number];
/** The most records one bulk action takes. */
export const BULK_MAX_ITEMS = 100;

export const COMMENT_MAX_CHARS = 2000;

/** One thing that happened to a voucher or draft. `type` is `comment`, `attachment`, `created`, `posted`, `reversed` or `approval:<action>`. */
export type ActivityEntry = {
  type: string;
  at: Date;
  actorName: string | null;
  text?: string;
};

/** `reversed` is a posted voucher that has a reversal; the rest are a draft's states. */
export const VOUCHER_LIST_STATUSES = [
  "posted",
  "reversed",
  "draft",
  "submitted",
  "rejected",
  "failed",
  "cancelled",
] as const;
export type VoucherListStatus = (typeof VOUCHER_LIST_STATUSES)[number];

/** The part of the profit and loss statement an income or expense group is shown in. */
export const STATEMENT_SECTIONS = [
  "revenue",
  "cost_of_sales",
  "operating_expense",
  "other_income",
  "finance_cost",
  "tax",
] as const;
export type StatementSection = (typeof STATEMENT_SECTIONS)[number];

/** The two registers: what was sold and what was bought, one row per posted document. */
export const REGISTER_SIDES = ["sales", "purchase"] as const;
export type RegisterSide = (typeof REGISTER_SIDES)[number];

/** How much of the input tax on a purchase may be claimed. */
export type ItcEligibility = "eligible" | "blocked" | "partly";

/** How far the goods on a purchase have been received. There are no purchase orders, so this is not three-way. */
export const RECEIPT_MATCH_STATUSES = [
  "received",
  "partly",
  "pending",
] as const;
export type ReceiptMatchStatus = (typeof RECEIPT_MATCH_STATUSES)[number];
export type ReceiptMatch = { status: ReceiptMatchStatus; receipts: string[] };

/** Why a credit or debit note was raised. */
export const NOTE_REASONS = [
  "return",
  "discount",
  "rate_difference",
  "quality",
  "quantity",
  "price",
] as const;
export type NoteReason = (typeof NOTE_REASONS)[number];

export const PARTY_SIDES = ["receivable", "payable"] as const;
export type PartySide = (typeof PARTY_SIDES)[number];

/** Recurring entries (RCR-1). */
export const RECURRING_FREQUENCIES = [
  "daily",
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
] as const;
export type RecurringFrequency = (typeof RECURRING_FREQUENCIES)[number];
export const RECURRING_KINDS = [
  "journal",
  "payment",
  "expense",
  "income",
] as const;
export type RecurringKind = (typeof RECURRING_KINDS)[number];
