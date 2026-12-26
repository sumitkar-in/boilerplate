import type {
  ItcEligibility,
  ReceiptMatch,
  RegisterSide,
} from "@boilerplate/contracts";
import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export const REGISTER_AMOUNTS = [
  "value",
  "cgst",
  "sgst",
  "igst",
  "cess",
  "otherTax",
  "total",
  "paid",
  "outstanding",
] as const;
export type RegisterAmount = (typeof REGISTER_AMOUNTS)[number];

export type RegisterRow = Record<RegisterAmount, string | null> & {
  id: string;
  sourceId: string;
  date: string;
  number: string;
  documentNo: string;
  reference: string | null;
  kind: string;
  partyId: string | null;
  partyName: string | null;
  buyerGstin: string | null;
  placeOfSupply: string | null;
  currency: string;
  itc: ItcEligibility | null;
  status: "posted" | "reversed" | "reversal";
  dueDate: string | null;
  originalNumber: string | null;
  reason: string | null;
  receipt: ReceiptMatch | null;
};

export type RegisterFilters = {
  from?: string;
  to?: string;
  branchId?: string;
  partyId?: string;
  search?: string;
  notesOnly?: "true";
};

export type RegisterPage = {
  rows: RegisterRow[];
  total: number;
  totals: Record<RegisterAmount, string>;
};

export const listRegister = (
  side: RegisterSide,
  query: RegisterFilters & { limit: number; offset: number },
) =>
  apiFetch<RegisterPage>(
    `/accounting/registers/${side}${buildQueryString(query)}`,
  );
