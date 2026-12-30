import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type WithholdingSection = {
  id: string;
  code: string;
  name: string;
  kind: "tds" | "tcs";
  rateBp: number;
  isActive: boolean;
};
export type WithholdingEntry = {
  voucherId: string;
  entryDate: string;
  sectionCode: string;
  kind: "tds" | "tcs";
  party: string;
  baseMinor: string;
  amountMinor: string;
  currency: string;
};

export const listWithholdingSections = () =>
  apiFetch<WithholdingSection[]>("/accounting/withholding/sections");
export const lastWithholdingSection = (partyId: string, kind: "tds" | "tcs") =>
  apiFetch<{ sectionCode: string | null }>(
    `/accounting/withholding/last-section${buildQueryString({ partyId, kind })}`,
  );
export const installWithholdingSections = (body: {
  tdsLedgerId: string;
  tcsLedgerId: string;
}) =>
  apiFetch<{ added: number }>("/accounting/withholding/sections/install", {
    method: "POST",
    body,
  });
export const listWithholdingEntries = (limit: number, offset: number) =>
  apiFetch<{ rows: WithholdingEntry[]; total: number }>(
    `/accounting/withholding/entries${buildQueryString({ limit, offset })}`,
  );
