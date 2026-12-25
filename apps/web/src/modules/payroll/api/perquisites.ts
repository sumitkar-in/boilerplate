import { apiDownload, apiFetch } from "../../../core/api-client";

export type Perquisite = {
  id: string;
  employeeName: string;
  month: string;
  kind: string;
  valueMinor: string;
  recoveredMinor: string;
  currency: string;
};

export const listPerquisites = () =>
  apiFetch<Perquisite[]>("/payroll/perquisites");
export const addPerquisite = (body: object) =>
  apiFetch<unknown>("/payroll/perquisites", { method: "POST", body });
export const removePerquisite = (id: string) =>
  apiFetch<unknown>(`/payroll/perquisites/${id}`, { method: "DELETE" });
export const myStatement = (year: number) =>
  apiDownload(`/payroll/me/statement?year=${year}`);
