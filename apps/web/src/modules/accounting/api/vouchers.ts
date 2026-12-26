import { apiFetch } from "../../../core/api-client";

export type EntryKind = "journal" | "payment" | "receipt" | "contra";
export type VoucherLineInput = {
  ledgerId: string;
  side: "debit" | "credit";
  minor: string;
  narration?: string;
  costCentres?: Array<{ costCentreId: string; minor: string }>;
};
export type VoucherInput = {
  voucherTypeId: string;
  voucherDate: string;
  currency: string;
  narration?: string;
  reference?: string;
  instrumentNo?: string;
  instrumentDate?: string;
  lines: VoucherLineInput[];
  idempotencyKey: string;
  branchId?: string;
};
export type PostedVoucher = {
  id: string;
  number: string;
  totalMinor: string;
  currency: string;
  voucherDate: string;
  replayed: boolean;
};

/** Posts a balanced voucher; the server checks the balance, the period lock and the numbering series. */
export const postVoucher = (body: VoucherInput) =>
  apiFetch<PostedVoucher>("/accounting/vouchers", { method: "POST", body });
