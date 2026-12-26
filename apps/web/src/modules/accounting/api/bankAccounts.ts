import { buildQueryString } from "@boilerplate/ui-common";
import type { BankAccountType } from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "./index";

export type BankAccount = {
  id: string;
  code: string;
  name: string;
  accountType: BankAccountType;
  bankName: string;
  bankBranch?: string | null;
  ifsc: string | null;
  accountLast4: string;
  overdraftLimitMinor: string;
  currency: string;
  ledgerId: string;
  isActive: boolean;
  branchIds: string[];
};
export type BankAccountInput = Partial<
  Omit<BankAccount, "id" | "currency" | "ledgerId" | "ifsc">
> & { ifsc?: string };
export type BankOpeningInput = {
  date: string;
  side: "debit" | "credit";
  amountMinor: string;
  branchId?: string;
  idempotencyKey: string;
};

/** The server's largest page; pickers read the whole list in one request. */
const PICKER_PAGE = 500;

export const listBankAccounts = (p: { limit: number; offset: number }) =>
  apiFetch<ListResult<BankAccount>>(
    `/accounting/bank-accounts${buildQueryString(p)}`,
  );
export const listAllBankAccounts = () =>
  listBankAccounts({ limit: PICKER_PAGE, offset: 0 }).then((page) => page.rows);
export const createBankAccount = (body: BankAccountInput) =>
  apiFetch<BankAccount>("/accounting/bank-accounts", { method: "POST", body });
export const updateBankAccount = (id: string, body: BankAccountInput) =>
  apiFetch<BankAccount>(`/accounting/bank-accounts/${id}`, {
    method: "PATCH",
    body,
  });
export const deleteBankAccount = (id: string) =>
  apiFetch<unknown>(`/accounting/bank-accounts/${id}`, { method: "DELETE" });
export const postBankOpening = (id: string, body: BankOpeningInput) =>
  apiFetch<{ number: string }>(`/accounting/bank-accounts/${id}/opening`, {
    method: "POST",
    body,
  });
