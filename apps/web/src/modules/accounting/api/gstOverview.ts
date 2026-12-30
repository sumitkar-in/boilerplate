import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type HeadAmounts = Record<"igst" | "cgst" | "sgst" | "cess", string>;
export type GstOverview = {
  gstin: string;
  period: string;
  currency: string;
  liability: HeadAmounts;
  reverseCharge: HeadAmounts;
  credit: HeadAmounts;
  cash: HeadAmounts;
  carried: HeadAmounts;
  cashTotalMinor: string;
  settled: boolean;
  /** Credit no imported GSTR-2B offers; null when none was imported. */
  held: HeadAmounts | null;
  filings: Array<{
    returnType: "gstr1" | "gstr3b";
    filedOn: string;
    reference: string | null;
  }>;
};

export const getGstOverview = (period: string, matchedOnly: boolean) =>
  apiFetch<GstOverview>(
    `/accounting/gst/overview${buildQueryString({
      period,
      matchedOnly: matchedOnly ? "true" : undefined,
    })}`,
  );
export const settleGst = (body: {
  period: string;
  date: string;
  paidFromLedgerId: string;
  interestMinor?: string;
  lateFeeMinor?: string;
  chargesLedgerId?: string;
  matchedOnly?: boolean;
}) =>
  apiFetch<{ posted: boolean }>("/accounting/gst/settlements", {
    method: "POST",
    body,
  });
export const recordGstFiling = (body: {
  period: string;
  returnType: "gstr1" | "gstr3b";
  filedOn: string;
  reference?: string;
}) => apiFetch("/accounting/gst/filings", { method: "PUT", body });
