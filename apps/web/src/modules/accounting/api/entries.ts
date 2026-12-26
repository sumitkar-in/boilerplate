import type { VoucherDraftStatus } from "@boilerplate/contracts";
import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "../api";
import type { DocInput } from "./documents";
import type { FormInitial } from "../components/documents/useDocumentForm";

export type EntryKind = "expense" | "income";
export type Entry = {
  id: string;
  date: string;
  status: VoucherDraftStatus;
  number: string | null;
  party: string | null;
  narration: string | null;
  totalMinor: string;
  outstandingMinor: string | null;
  currency: string;
  input: FormInitial["input"];
};

export const listEntries = (
  kind: EntryKind,
  q: {
    limit: number;
    offset: number;
    search?: string;
    from?: string;
    to?: string;
  },
) =>
  apiFetch<ListResult<Entry>>(
    `/accounting/${kind}-entries${buildQueryString(q)}`,
  );
export const saveEntry = (id: string | null, { kind, ...body }: DocInput) =>
  apiFetch(`/accounting/${kind}-entries${id ? `/${id}` : ""}`, {
    method: id ? "PUT" : "POST",
    body,
  });
