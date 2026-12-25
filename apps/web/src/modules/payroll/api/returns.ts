import { apiFetch } from "../../../core/api-client";

export type Challan = {
  id: string;
  bsrCode: string;
  serial: string;
  depositedOn: string;
  amountMinor: string;
  currency: string;
  allocations: Array<{ month: string; amountMinor: string }>;
};

export const listChallans = () => apiFetch<Challan[]>("/payroll/challans");
export const addChallan = (body: object) =>
  apiFetch<unknown>("/payroll/challans", { method: "POST", body });
export const removeChallan = (id: string) =>
  apiFetch<unknown>(`/payroll/challans/${id}`, { method: "DELETE" });
