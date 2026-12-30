import { apiFetch } from "../../../core/api-client";

export type DocKind =
  "sales" | "sales_return" | "purchase" | "purchase_return" | "expense" | "income";
export type LedgerOption = {
  id: string;
  code: string;
  name: string;
  nature: "asset" | "liability" | "equity" | "income" | "expense";
  isSystem: boolean;
  defaultCostCentreId?: string | null;
};
export type PartyOption = {
  id: string;
  code: string;
  name: string;
  kind: "customer" | "vendor" | "both";
  isActive: boolean;
  receivableLedgerId: string | null;
  payableLedgerId: string | null;
};
export type DocItem = {
  /** What the goods or service is, for GST returns and e-invoices. */
  hsnCode?: string;
  unitCode?: string;
  quantity?: string;
  ledgerId: string;
  amountMinor: string;
  narration?: string;
  taxCodeId?: string;
  costCentreId?: string;
};
export type StockReturnItem = {
  itemId: string;
  warehouseId: string;
  quantity: string;
  unitCostMinor?: string;
};
export type DocInput = {
  kind: DocKind;
  date: string;
  dueDate?: string;
  currency: string;
  narration?: string;
  items: DocItem[];
  stockItems?: StockReturnItem[];
  idempotencyKey: string;
  receivedIntoLedgerId?: string;
  partyId?: string;
  billNo?: string;
  billDate?: string;
  paidFromLedgerId?: string;
  priceInclusive?: boolean;
  reverseCharge?: boolean;
  withholdingSection?: string;
  roundOff?: boolean;
  addsToInvoiceId?: string;
  counterpartyJurisdiction?: string;
  branchId?: string;
};
export type PostedDoc = {
  /** Nothing is in the books yet: a draft waits for a second person. */
  awaitingApproval?: boolean;
  id: string;
  number: string;
  totalMinor: string;
  currency: string;
  voucherDate: string;
  replayed: boolean;
  bills: Array<{ id: string; billNo: string }>;
  stockDocument?: {
    id: string;
    number: string;
    replayed: boolean;
    voucherId: string | null;
  };
  /** Things to look at that did not stop the posting, e.g. a party over its credit limit. */
  warnings?: Array<{
    code: string;
    limitMinor: string;
    exposureMinor: string;
    currency: string;
  }>;
};

export type InventoryItemOption = {
  id: string;
  sku: string;
  name: string;
  isStocked: boolean;
  isActive?: boolean;
};
export type WarehouseOption = {
  id: string;
  code?: string;
  name: string;
  isTransit?: boolean;
  isActive?: boolean;
};

export const listLedgers = () =>
  apiFetch<{ rows: LedgerOption[] }>(
    "/accounting/ledgers?limit=500&sortBy=code",
  );
export const listParties = () =>
  apiFetch<{ rows: PartyOption[] }>(
    "/accounting/parties?limit=500&sortBy=code",
  );
export const listStockItems = () =>
  apiFetch<{ rows: InventoryItemOption[] }>("/inventory/items?limit=500").then(
    (p) => p.rows.filter((i) => i.isStocked && i.isActive !== false),
  );
export const listWarehouses = () =>
  apiFetch<{ rows: WarehouseOption[] }>("/inventory/warehouses?limit=500").then(
    (p) => p.rows.filter((w) => !w.isTransit && w.isActive !== false),
  );

const PATHS: Record<DocKind, string> = {
  sales: "/accounting/invoices/sales",
  sales_return: "/accounting/invoices/sales-return",
  purchase: "/accounting/invoices/purchase",
  purchase_return: "/accounting/invoices/purchase-return",
  expense: "/accounting/expenses",
  income: "/accounting/income-entries",
};

/** The server builds the voucher; the client only sends what the user entered. */
export function postDocument({ kind, ...body }: DocInput) {
  return apiFetch<PostedDoc>(PATHS[kind], { method: "POST", body });
}
