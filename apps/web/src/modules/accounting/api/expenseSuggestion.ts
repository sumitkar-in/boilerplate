import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export const suggestExpense = (text: string) =>
  apiFetch<{ ledgerId: string | null }>(
    `/accounting/expense-suggestion${buildQueryString({ text })}`,
  );
