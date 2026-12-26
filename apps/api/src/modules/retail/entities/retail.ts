import {
  bigint,
  boolean,
  char,
  date,
  integer,
  pgTable,
  text,
  jsonb,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const big = (name: string) => bigint(name, { mode: 'bigint' });
const stamp = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const retailSettings = pgTable('retail_settings', {
  id: boolean('id').primaryKey().default(true),
  approvalAboveMinor: bigint('approval_above_minor', { mode: 'bigint' }),
  salesLedgerId: uuid('sales_ledger_id'),
  purchaseVarianceLedgerId: uuid('purchase_variance_ledger_id'),
  defaultWarehouseId: uuid('default_warehouse_id'),
  roundingMode: varchar('rounding_mode', { length: 12 })
    .notNull()
    .default('HALF_UP'),
  billPrefix: varchar('bill_prefix', { length: 12 }).notNull().default('BILL-'),
  purchasePrefix: varchar('purchase_prefix', { length: 12 })
    .notNull()
    .default('PUR-'),
  grnPrefix: varchar('grn_prefix', { length: 12 }).notNull().default('GRN-'),
  /** Let a bill sell more than is on hand; the shortfall is billed without moving stock. */
  allowWithoutStock: boolean('allow_without_stock').notNull().default(false),
  salesReturnPrefix: varchar('sales_return_prefix', { length: 12 })
    .notNull()
    .default('SR-'),
  purchaseReturnPrefix: varchar('purchase_return_prefix', { length: 12 })
    .notNull()
    .default('PR-'),
  codePadding: integer('code_padding').notNull().default(6),
  advancePrefix: varchar('advance_prefix', { length: 12 })
    .notNull()
    .default('ADV-'),
  creditLimitAction: varchar('credit_limit_action', { length: 8 })
    .$type<'warn' | 'block'>()
    .notNull()
    .default('warn'),
  loyaltyEnabled: boolean('loyalty_enabled').notNull().default(false),
  loyaltyEarnPerMinor: big('loyalty_earn_per_minor').notNull().default(10000n),
  loyaltyPointValueMinor: big('loyalty_point_value_minor')
    .notNull()
    .default(100n),
  loyaltyMinRedeem: integer('loyalty_min_redeem').notNull().default(1),
  loyaltyExpiryDays: integer('loyalty_expiry_days'),
  supplierReminders: boolean('supplier_reminders').notNull().default(false),
  supplierReminderRecipients: text('supplier_reminder_recipients')
    .notNull()
    .default(''),
  supplierReminderDays: integer('supplier_reminder_days').notNull().default(3),
  requireRegister: boolean('require_register').notNull().default(false),
  cashDifferenceLedgerId: uuid('cash_difference_ledger_id'),
  cashMovementLedgerId: uuid('cash_movement_ledger_id'),
  memberDiscountLimitBp: integer('member_discount_limit_bp'),
  adminDiscountLimitBp: integer('admin_discount_limit_bp'),
  discountApprovalMinutes: integer('discount_approval_minutes')
    .notNull()
    .default(30),
  customerDueAlertDays: integer('customer_due_alert_days'),
  customerOverdueEveryDays: integer('customer_overdue_every_days'),
  customerReceiptsSince: date('customer_receipts_since', { mode: 'string' }),
  receiptShowLogo: boolean('receipt_show_logo').notNull().default(true),
  receiptTerms: varchar('receipt_terms', { length: 500 }),
  signatoryName: varchar('signatory_name', { length: 80 }),
  signatureImage: text('signature_image'),
  invoiceTitle: varchar('invoice_title', { length: 60 }),
  invoiceTerms: varchar('invoice_terms', { length: 2000 }),
  invoiceFooter: varchar('invoice_footer', { length: 300 }),
  invoicePaper: varchar('invoice_paper', { length: 2 })
    .$type<'A4' | 'A5'>()
    .notNull()
    .default('A4'),
  invoiceShowHsn: boolean('invoice_show_hsn').notNull().default(true),
  invoiceShowDiscount: boolean('invoice_show_discount').notNull().default(true),
  updatedAt: stamp('updated_at'),
});

export const PAYMENT_MODE_KINDS = [
  'cash',
  'card',
  'upi',
  'bank',
  'gateway',
  'other',
] as const;
export const EXCHANGE_KIND = 'exchange';
/** 'exchange' is the system's own mode for goods taken back against new ones; nobody can choose it. */
export type PaymentModeKind =
  (typeof PAYMENT_MODE_KINDS)[number] | typeof EXCHANGE_KIND;

export const retailPaymentMode = pgTable('retail_payment_modes', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 32 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  ledgerId: uuid('ledger_id').notNull(),
  kind: varchar('kind', { length: 16 })
    .$type<PaymentModeKind>()
    .notNull()
    .default('other'),
  upiVpa: varchar('upi_vpa', { length: 100 }),
  upiPayeeName: varchar('upi_payee_name', { length: 100 }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: stamp('created_at'),
  updatedAt: stamp('updated_at'),
});

export const retailBill = pgTable('retail_bills', {
  id: uuid('id').primaryKey().defaultRandom(),
  number: varchar('number', { length: 64 }).notNull(),
  billDate: date('bill_date', { mode: 'string' }).notNull(),
  branchId: uuid('branch_id'),
  warehouseId: uuid('warehouse_id').notNull(),
  partyId: uuid('party_id'),
  currency: char('currency', { length: 3 }).notNull(),
  subtotalMinor: big('subtotal_minor').notNull(),
  taxMinor: big('tax_minor').notNull().default(0n),
  totalMinor: big('total_minor').notNull(),
  status: varchar('status', { length: 10 }).notNull().default('posted'),
  voucherId: uuid('voucher_id').notNull(),
  stockDocumentId: uuid('stock_document_id'),
  returnedOn: date('returned_on', { mode: 'string' }),
  returnReason: varchar('return_reason', { length: 500 }),
  returnVoucherId: uuid('return_voucher_id'),
  returnStockDocumentId: uuid('return_stock_document_id'),
  priceInclusive: boolean('price_inclusive').notNull().default(false),
  redeemedPoints: integer('redeemed_points').notNull().default(0),
  redeemedMinor: big('redeemed_minor').notNull().default(0n),
  billDiscountMinor: big('bill_discount_minor').notNull().default(0n),
  couponCode: varchar('coupon_code', { length: 32 }),
  seriesId: uuid('series_id'),
  replacesBillId: uuid('replaces_bill_id'),
  salespersonId: uuid('salesperson_id'),
  invoiceSnapshot: jsonb('invoice_snapshot'),
  idempotencyKey: varchar('idempotency_key', { length: 100 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  registerSessionId: uuid('register_session_id'),
  returnSessionId: uuid('return_session_id'),
  returnedBy: uuid('returned_by'),
  createdBy: uuid('created_by'),
  createdAt: stamp('created_at'),
});

export const retailBillLine = pgTable('retail_bill_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  billId: uuid('bill_id').notNull(),
  lineNo: integer('line_no').notNull(),
  itemId: uuid('item_id').notNull(),
  quantity: varchar('quantity', { length: 32 }).notNull(),
  /** The part of the quantity sold without stock behind it. */
  unissuedQuantity: varchar('unissued_quantity', { length: 32 })
    .notNull()
    .default('0'),
  /** The lot a tracked item was sold from. */
  lotId: uuid('lot_id'),
  unitPriceMinor: big('unit_price_minor').notNull(),
  discountMinor: big('discount_minor').notNull().default(0n),
  taxCodeId: uuid('tax_code_id'),
  amountMinor: big('amount_minor').notNull(),
  billDiscountMinor: big('bill_discount_minor').notNull().default(0n),
  hsnCode: varchar('hsn_code', { length: 8 }),
  unitCode: varchar('unit_code', { length: 16 }),
});

export const retailBillPayment = pgTable('retail_bill_payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  billId: uuid('bill_id').notNull(),
  modeId: uuid('mode_id').notNull(),
  amountMinor: big('amount_minor').notNull(),
  reference: varchar('reference', { length: 64 }),
});

export const retailPurchase = pgTable('retail_purchases', {
  id: uuid('id').primaryKey().defaultRandom(),
  number: varchar('number', { length: 64 }).notNull(),
  supplierBillNo: varchar('supplier_bill_no', { length: 64 }).notNull(),
  purchaseDate: date('purchase_date', { mode: 'string' }).notNull(),
  partyId: uuid('party_id').notNull(),
  branchId: uuid('branch_id'),
  currency: char('currency', { length: 3 }).notNull(),
  subtotalMinor: big('subtotal_minor').notNull(),
  taxMinor: big('tax_minor').notNull().default(0n),
  totalMinor: big('total_minor').notNull(),
  status: varchar('status', { length: 16 }).notNull().default('open'),
  voucherId: uuid('voucher_id').notNull(),
  idempotencyKey: varchar('idempotency_key', { length: 100 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  createdBy: uuid('created_by'),
  createdAt: stamp('created_at'),
  updatedAt: stamp('updated_at'),
});

export const retailPurchaseLine = pgTable('retail_purchase_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  purchaseId: uuid('purchase_id').notNull(),
  lineNo: integer('line_no').notNull(),
  itemId: uuid('item_id').notNull(),
  quantity: varchar('quantity', { length: 32 }).notNull(),
  unitCostMinor: big('unit_cost_minor').notNull(),
  discountMinor: big('discount_minor').notNull().default(0n),
  taxCodeId: uuid('tax_code_id'),
  amountMinor: big('amount_minor').notNull(),
  receivedQuantity: varchar('received_quantity', { length: 32 })
    .notNull()
    .default('0'),
});

export const retailGrn = pgTable('retail_grns', {
  id: uuid('id').primaryKey().defaultRandom(),
  number: varchar('number', { length: 64 }).notNull(),
  purchaseId: uuid('purchase_id').notNull(),
  warehouseId: uuid('warehouse_id').notNull(),
  receiptDate: date('receipt_date', { mode: 'string' }).notNull(),
  stockDocumentId: uuid('stock_document_id').notNull(),
  idempotencyKey: varchar('idempotency_key', { length: 100 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  createdBy: uuid('created_by'),
  createdAt: stamp('created_at'),
});

export const retailGrnLine = pgTable('retail_grn_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  grnId: uuid('grn_id').notNull(),
  purchaseLineId: uuid('purchase_line_id').notNull(),
  itemId: uuid('item_id').notNull(),
  quantity: varchar('quantity', { length: 32 }).notNull(),
});

export const retailReturn = pgTable('retail_returns', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: varchar('kind', { length: 8 }).$type<'sale' | 'purchase'>().notNull(),
  number: varchar('number', { length: 64 }).notNull(),
  sourceId: uuid('source_id').notNull(),
  sourceNumber: varchar('source_number', { length: 64 }).notNull(),
  returnDate: date('return_date', { mode: 'string' }).notNull(),
  partyId: uuid('party_id'),
  currency: char('currency', { length: 3 }).notNull(),
  subtotalMinor: big('subtotal_minor').notNull(),
  taxMinor: big('tax_minor').notNull().default(0n),
  totalMinor: big('total_minor').notNull(),
  reason: varchar('reason', { length: 500 }).notNull(),
  voucherId: uuid('voucher_id'),
  stockDocumentId: uuid('stock_document_id'),
  idempotencyKey: varchar('idempotency_key', { length: 100 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  registerSessionId: uuid('register_session_id'),
  createdBy: uuid('created_by'),
  createdAt: stamp('created_at'),
});

export const retailReturnLine = pgTable('retail_return_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  returnId: uuid('return_id').notNull(),
  lineNo: integer('line_no').notNull(),
  sourceLineNo: integer('source_line_no').notNull(),
  itemId: uuid('item_id').notNull(),
  lotId: uuid('lot_id'),
  quantity: varchar('quantity', { length: 32 }).notNull(),
  netMinor: big('net_minor').notNull(),
  taxMinor: big('tax_minor').notNull(),
});

export const retailReturnPayment = pgTable('retail_return_payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  returnId: uuid('return_id').notNull(),
  modeId: uuid('mode_id').notNull(),
  amountMinor: big('amount_minor').notNull(),
  reference: varchar('reference', { length: 64 }),
});

export const retailSupplierReminder = pgTable('retail_supplier_reminders', {
  billId: uuid('bill_id').primaryKey(),
  createdAt: stamp('created_at'),
});
