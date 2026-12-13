import { apiFetch } from "../../../core/api-client";

export type DocKind = "sales" | "purchase" | "expense";
export type LedgerOption = {
  id: string;
  code: string;
  name: string;
  nature: "asset" | "liability" | "equity" | "income" | "expense";
  isSystem: boolean;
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
  ledgerId: string;
  amountMinor: string;
  narration?: string;
  taxCodeId?: string;
  costCentreId?: string;
};
export type DocInput = {
  kind: DocKind;
  date: string;
  dueDate?: string;
  currency: string;
  narration?: string;
  items: DocItem[];
  idempotencyKey: string;
  partyId?: string;
  billNo?: string;
  paidFromLedgerId?: string;
  priceInclusive?: boolean;
  counterpartyJurisdiction?: string;
  branchId?: string;
};
export type PostedDoc = {
  id: string;
  number: string;
  totalMinor: string;
  currency: string;
  voucherDate: string;
  replayed: boolean;
  bills: Array<{ id: string; billNo: string }>;
  /** Things to look at that did not stop the posting, e.g. a party over its credit limit. */
  warnings?: Array<{
    code: string;
    limitMinor: string;
    exposureMinor: string;
    currency: string;
  }>;
};

export const listLedgers = () =>
  apiFetch<{ rows: LedgerOption[] }>(
    "/accounting/ledgers?limit=500&sortBy=code",
  );
export const listParties = () =>
  apiFetch<{ rows: PartyOption[] }>(
    "/accounting/parties?limit=500&sortBy=code",
  );

const PATHS: Record<DocKind, string> = {
  sales: "/accounting/invoices/sales",
  purchase: "/accounting/invoices/purchase",
  expense: "/accounting/expenses",
};

/** The server builds the voucher; the client only sends what the user entered. */
export function postDocument({ kind, ...body }: DocInput) {
  return apiFetch<PostedDoc>(PATHS[kind], { method: "POST", body });
}
