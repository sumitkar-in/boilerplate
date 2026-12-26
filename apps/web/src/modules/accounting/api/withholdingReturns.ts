import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

const BASE = "/accounting/withholding";
export type Quarter = { kind: "tds" | "tcs"; year: number; quarter: number };
export type ReturnRow = {
  voucherId: string;
  number: string;
  date: string;
  partyId: string;
  party: string;
  pan: string | null;
  sectionCode: string;
  currency: string;
  baseMinor: string;
  amountMinor: string;
  challanNo: string | null;
  paidOn: string | null;
  bankCode: string | null;
};
export type QuarterReturn = {
  from: string;
  to: string;
  rows: ReturnRow[];
  issued: Array<{ partyId: string; issuedOn: string }>;
};
export type Certificate = {
  id: string;
  party: string;
  sectionCode: string;
  reference: string;
  rateBp: number;
  validFrom: string;
  validTo: string;
  limitMinor: string;
  currency: string;
};

export const getQuarter = (q: Quarter) =>
  apiFetch<QuarterReturn>(`${BASE}/returns${buildQueryString(q)}`);
export const addChallan = (body: {
  kind: string;
  challanNo: string;
  bankCode?: string;
  paidOn: string;
  paidFromLedgerId: string;
  voucherIds: string[];
  interestMinor?: string;
  lateFeeMinor?: string;
  chargesLedgerId?: string;
}) =>
  apiFetch<{ posted: boolean }>(`${BASE}/challans`, { method: "POST", body });
export const markIssued = (
  body: Quarter & { partyId: string; issuedOn: string },
) => apiFetch(`${BASE}/issued`, { method: "PUT", body });
export const listCertificates = () =>
  apiFetch<Certificate[]>(`${BASE}/certificates`);
export const addCertificate = (body: {
  partyId: string;
  sectionCode: string;
  reference: string;
  rateBp: number;
  validFrom: string;
  validTo: string;
  limitMinor: string;
}) => apiFetch(`${BASE}/certificates`, { method: "POST", body });
export const getPan = (partyId: string) =>
  apiFetch<{ masked: string | null; payeeType: string | null }>(
    `${BASE}/parties/${partyId}/pan`,
  );
export const setPan = (partyId: string, pan: string) =>
  apiFetch(`${BASE}/parties/${partyId}/pan`, {
    method: "PUT",
    body: { pan },
  });
