import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type FlatStatement = {
  currency: string | null;
  columns: Array<{ from: string | null; to: string | null; previous: boolean }>;
  rows: Array<{
    kind: "heading" | "line" | "total" | "memo";
    key?: string;
    name?: string;
    amountsMinor?: string[];
  }>;
  balanced: boolean;
};

export const getStatement = (path: string, query: Record<string, string>) =>
  apiFetch<FlatStatement>(`/accounting/reports/${path}${buildQueryString(query)}`);
