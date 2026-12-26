import { buildQueryString } from "@boilerplate/ui-common";
import type { StatementSection } from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";

export type SectionedProfitLoss = {
  currency: string | null;
  columns: Array<{ from: string | null; to: string | null; previous: boolean }>;
  sections: Array<{
    key: StatementSection;
    totalsMinor: string[];
    lines: Array<{ id: string; code: string; name: string; amountsMinor: string[] }>;
  }>;
  grossProfitMinor: string[];
  operatingProfitMinor: string[];
  profitBeforeTaxMinor: string[];
  netProfitMinor: string[];
};

export const getSectionedProfitLoss = (query: Record<string, string>) =>
  apiFetch<SectionedProfitLoss>(
    `/accounting/reports/profit-loss/sections${buildQueryString(query)}`,
  );
