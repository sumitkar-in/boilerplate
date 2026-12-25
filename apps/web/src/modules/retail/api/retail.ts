import { listQuery } from "./listQuery";
import { type ServerTableQuery } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type Page<T> = { rows: T[]; total: number };

export type BillLineInput = {
  itemId: string;
  quantity: string;
  unitPriceMinor: string;
  discountMinor?: string;
  taxCodeId?: string | null;
  lotId?: string;
};
export type PaymentInput = { modeId: string; amountMinor: string };
export type BillPreviewBody = {
  billDate: string;
  partyId?: string;
  priceInclusive?: boolean;
  billDiscountMinor?: string;
  couponCode?: string;
  redeemPoints?: number;
  lines: BillLineInput[];
};
export type BillTaxLine = {
  itemNo: number;
  component: string;
  label: string;
  rateBp: number;
  baseMinor: string;
  amountMinor: string;
};
export type BillPreview = {
  currency: string;
  discount?: { discountBp: number; limitBp: number | null; over: boolean };
  subtotalMinor: string;
  taxMinor: string;
  totalMinor: string;
  lines: Array<{ lineNo: number; amountMinor: string; netMinor: string }>;
  taxLines?: BillTaxLine[];
};
export type Bill = {
  cashierName?: string;
  branchId?: string | null;
  id: string;
  partyId: string | null;
  /** Returned on a new bill when the sale passes the customer's credit limit. */
  warnings?: Array<{ code: string }>;
  number: string;
  billDate: string;
  status: "posted" | "returned";
  currency: string;
  subtotalMinor: string;
  taxMinor: string;
  totalMinor: string;
  returnedOn: string | null;
  returnReason: string | null;
  /** Returned item by item so far (list rows only). */
  returnedMinor?: string;
  fullyReturned?: boolean;
};
export type BillDetail = Bill & {
  priceInclusive: boolean;
  billDiscountMinor: string;
  redeemedPoints: number;
  redeemedMinor: string;
  partyId: string | null;
  invoiceSnapshot: {
    buyer: { phone: string | null; email: string | null } | null;
  } | null;
  lines: Array<{
    lineNo: number;
    itemId: string;
    taxCodeId: string | null;
    discountMinor: string;
    lotId: string | null;
    item: string;
    sku: string;
    quantity: string;
    unitPriceMinor: string;
    amountMinor: string;
  }>;
  payments: Array<{ modeId: string; name: string; amountMinor: string }>;
  taxLines: BillTaxLine[];
};

export const previewBill = (body: BillPreviewBody) =>
  apiFetch<BillPreview>("/retail/bills/preview", { method: "POST", body });
export const createBill = (
  body: BillPreviewBody & {
    payments: PaymentInput[];
    idempotencyKey: string;
    customFields?: Record<string, string>;
    branchId?: string;
    warehouseId?: string;
    partyId?: string;
    seriesId?: string;
    draftId?: string;
    shipToId?: string;
    replacesBillId?: string;
  },
) => apiFetch<Bill>("/retail/bills", { method: "POST", body });
export const listBills = (
  q: ServerTableQuery,
  branchId?: string,
  cashierId?: string,
) => {
  const query = listQuery(q, branchId);
  const cashier = cashierId ? `${query ? "&" : "?"}cashierId=${cashierId}` : "";
  return apiFetch<Page<Bill>>(`/retail/bills${query}${cashier}`);
};
export const billCashiers = () =>
  apiFetch<Array<{ id: string; name: string }>>("/retail/bills/cashiers");
export const getBill = (id: string) =>
  apiFetch<BillDetail>(`/retail/bills/${id}`);
export type Purchase = {
  branchId?: string | null;
  id: string;
  number: string;
  supplierBillNo: string;
  purchaseDate: string;
  status: "open" | "partly_received" | "received";
  currency: string;
  subtotalMinor: string;
  taxMinor: string;
  totalMinor: string;
  returnedMinor?: string;
  fullyReturned?: boolean;
};
export type PurchaseDetail = Purchase & {
  lines: Array<{
    id: string;
    item: string;
    sku: string;
    quantity: string;
    receivedQuantity: string;
    tracking?: string;
    unitCostMinor: string;
    amountMinor: string;
  }>;
  taxLines: BillTaxLine[];
};
export type PurchaseBody = {
  partyId: string;
  supplierBillNo: string;
  purchaseDate: string;
  idempotencyKey: string;
  branchId?: string;
  lines: Array<{
    itemId: string;
    quantity: string;
    unitCostMinor: string;
    discountMinor?: string;
    taxCodeId?: string | null;
  }>;
};
export type Totals = {
  currency: string;
  subtotalMinor: string;
  taxMinor: string;
  totalMinor: string;
};
export type GrnLotInput = {
  lotNo: string;
  imei2?: string;
  quantity: string;
  mfgDate?: string;
  expiryDate?: string;
  salePriceMinor?: string;
};
export type GrnBody = {
  warehouseId: string;
  receiptDate: string;
  idempotencyKey: string;
  lines: Array<{
    purchaseLineId: string;
    quantity: string;
    lots?: GrnLotInput[];
  }>;
};
export type Grn = {
  branchId?: string | null;
  id: string;
  number: string;
  purchaseId: string;
  purchaseNumber: string;
  receiptDate: string;
};

export const listPurchases = (q: ServerTableQuery, branchId?: string) =>
  apiFetch<Page<Purchase>>(`/retail/purchases${listQuery(q, branchId)}`);
export const getPurchase = (id: string) =>
  apiFetch<PurchaseDetail>(`/retail/purchases/${id}`);
export const createPurchase = (body: PurchaseBody) =>
  apiFetch<Purchase>("/retail/purchases", { method: "POST", body });
export const previewPurchase = (
  body: Pick<PurchaseBody, "partyId" | "purchaseDate" | "lines">,
) => apiFetch<Totals>("/retail/purchases/preview", { method: "POST", body });
export const receivePurchase = (id: string, body: GrnBody) =>
  apiFetch<Grn>(`/retail/purchases/${id}/receive`, { method: "POST", body });
export const listGrns = (q: ServerTableQuery, branchId?: string) =>
  apiFetch<Page<Grn>>(`/retail/grns${listQuery(q, branchId)}`);

export type RetailSettings = {
  memberDiscountLimitBp: number | null;
  adminDiscountLimitBp: number | null;
  discountApprovalMinutes: number;
  requireRegister: boolean;
  cashDifferenceLedgerId: string | null;
  cashMovementLedgerId: string | null;
  loyaltyEnabled: boolean;
  loyaltyEarnPerMinor: string;
  loyaltyPointValueMinor: string;
  loyaltyMinRedeem: number;
  loyaltyExpiryDays: number | null;
  creditLimitAction: "warn" | "block";
  receiptShowLogo: boolean;
  receiptTerms: string | null;
  signatoryName: string | null;
  signatureImage: string | null;
  approvalAboveMinor: string | null;
  allowWithoutStock: boolean;
  salesLedgerId: string | null;
  purchaseVarianceLedgerId: string | null;
  salesReturnPrefix: string;
  purchaseReturnPrefix: string;
  defaultWarehouseId: string | null;
  roundingMode: string;
  billPrefix: string;
  purchasePrefix: string;
  grnPrefix: string;
  codePadding: number;
  advancePrefix: string;
  invoiceTitle: string | null;
  invoiceTerms: string | null;
  invoiceFooter: string | null;
  invoicePaper: "A4" | "A5";
  invoiceShowHsn: boolean;
  invoiceShowDiscount: boolean;
};
export type PaymentMode = {
  id: string;
  code: string;
  name: string;
  ledgerId: string;
  isActive: boolean;
  kind: PaymentModeKind;
  upiVpa: string | null;
  upiPayeeName: string | null;
};
export const PAYMENT_MODE_KINDS = [
  "cash",
  "card",
  "upi",
  "bank",
  "gateway",
  "other",
] as const;
export type PaymentModeKind = (typeof PAYMENT_MODE_KINDS)[number];
export type DayReport = {
  date: string;
  currency: string | null;
  bills: number;
  returns: number;
  subtotalMinor: string;
  taxMinor: string;
  totalMinor: string;
  returnedMinor: string;
  byMode: Array<{ modeId: string; name: string; amountMinor: string }>;
};

export const getSettings = () => apiFetch<RetailSettings>("/retail/settings");
export const saveSettings = (body: Partial<RetailSettings>) =>
  apiFetch<RetailSettings>("/retail/settings", { method: "PUT", body });
export const listModes = () => apiFetch<PaymentMode[]>("/retail/payment-modes");
export const createMode = (body: {
  code: string;
  name: string;
  ledgerId: string;
  kind: PaymentModeKind;
}) => apiFetch<PaymentMode>("/retail/payment-modes", { method: "POST", body });
export const updateMode = (id: string, body: Partial<PaymentMode>) =>
  apiFetch<PaymentMode>(`/retail/payment-modes/${id}`, {
    method: "PATCH",
    body,
  });
export const dayReport = (date: string) =>
  apiFetch<DayReport>(`/retail/reports/day?date=${date}`);

export type DiscountRequest = {
  id: string;
  discountBp: number;
  totalMinor: string;
  currency: string;
  requestedBy: string;
  createdAt: string;
};
const APPROVALS = "/retail/discount-approvals";
export const askDiscountApproval = (body: BillPreviewBody) =>
  apiFetch(APPROVALS, { method: "POST", body });
export const listDiscountRequests = () =>
  apiFetch<DiscountRequest[]>(APPROVALS);
export const approveDiscount = (id: string) =>
  apiFetch(`${APPROVALS}/${id}/approve`, { method: "POST" });

export type BillField = {
  id: string;
  label: string;
  type: "text" | "number" | "date" | "select";
  options: string[];
  isActive: boolean;
};
export const listBillFields = () =>
  apiFetch<BillField[]>("/retail/bill-fields");
export const addBillField = (body: {
  label: string;
  type: BillField["type"];
  options?: string[];
}) => apiFetch<BillField>("/retail/bill-fields", { method: "POST", body });
export const setBillField = (id: string, isActive: boolean) =>
  apiFetch(`/retail/bill-fields/${id}`, {
    method: "PATCH",
    body: { isActive },
  });
