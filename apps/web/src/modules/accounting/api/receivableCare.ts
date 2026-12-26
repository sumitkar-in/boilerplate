import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type ReceivableCare = {
  buckets: string[];
  provisionRatesBp: number[] | null;
  provisionExpenseLedgerId: string | null;
  provisionLedgerId: string | null;
  reminderDays: number[];
};
export type Provision = {
  currency: string | null;
  requiredMinor: string;
  bookedMinor: string;
  adjustmentMinor: string;
};

const SETTINGS = "/accounting/settings/receivable-care";
export const getReceivableCare = () => apiFetch<ReceivableCare>(SETTINGS);
export const saveReceivableCare = (body: Omit<ReceivableCare, "buckets">) =>
  apiFetch<ReceivableCare>(SETTINGS, { method: "PUT", body });
export const previewProvision = (asOf: string) =>
  apiFetch<Provision>(
    `/accounting/receivables-provision${buildQueryString({ asOf })}`,
  );
export const bookProvision = (asOf: string) =>
  apiFetch("/accounting/receivables-provision", {
    method: "POST",
    body: { asOf },
  });
