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
export const myStatement = (year: number, company?: string) =>
  apiDownload(
    `/payroll/me/statement?year=${year}${company ? `&company=${company}` : ""}`,
  );
export const myStatementCompanies = () =>
  apiFetch<Array<{ id: string; name: string | null }>>(
    "/payroll/me/statement/companies",
  );
