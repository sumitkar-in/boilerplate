import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type EinvoiceRow = {
  voucherId: string;
  documentNo: string | null;
  date: string;
  party: string | null;
  einvoiceStatus: string | null;
  irn: string | null;
  ewaybillStatus: string | null;
  ewaybillNo: string | null;
  error: string | null;
};
export type EinvoicePage = {
  rows: EinvoiceRow[];
  total: number;
  providerEnabled: boolean;
};

export const listEinvoices = (limit: number, offset: number) =>
  apiFetch<EinvoicePage>(
    `/accounting/einvoices${buildQueryString({ limit, offset })}`,
  );
export const getEinvoiceJson = (voucherId: string) =>
  apiFetch<object>(`/accounting/einvoices/${voucherId}/json`);
export const submitEinvoice = (
  voucherId: string,
  body: {
    type: "einvoice" | "ewaybill";
    distanceKm?: number;
    vehicleNo?: string;
  },
) =>
  apiFetch(`/accounting/einvoices/${voucherId}/submit`, {
    method: "POST",
    body,
  });
export const cancelIrn = (
  voucherId: string,
  body: {
    type: "einvoice" | "ewaybill";
    reasonCode: string;
    remarks: string;
  },
) =>
  apiFetch(`/accounting/einvoices/${voucherId}/cancel`, {
    method: "POST",
    body,
  });
