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

export type PayCompany = {
  id: string;
  name: string;
  pan: string | null;
  tan: string | null;
};
export const payCompanies = () => apiFetch<PayCompany[]>("/payroll/companies");
export const setCompanyTan = (id: string, tan: string) =>
  apiFetch<unknown>(`/payroll/companies/${id}/tan`, {
    method: "PUT",
    body: { tan },
  });
export const listChallans = (company: string) =>
  apiFetch<Challan[]>(`/payroll/challans?company=${company}`);
export const addChallan = (body: object) =>
  apiFetch<unknown>("/payroll/challans", { method: "POST", body });
export const removeChallan = (id: string) =>
  apiFetch<unknown>(`/payroll/challans/${id}`, { method: "DELETE" });
