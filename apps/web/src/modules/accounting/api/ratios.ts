import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { Range } from ".";

export const RATIOS = [
  "current",
  "quick",
  "netMarginPercent",
  "debtToEquity",
] as const;
export type Ratios = {
  ratios: Record<(typeof RATIOS)[number], string | null>;
};

export const getRatios = (p: Range) =>
  apiFetch<Ratios>(`/accounting/reports/ratios${buildQueryString(p)}`);
