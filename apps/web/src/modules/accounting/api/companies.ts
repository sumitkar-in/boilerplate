import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "./index";

export type Company = {
  id: string;
  code: string;
  name: string;
  gstin?: string | null;
  panNumber?: string | null;
  jurisdictionCode?: string | null;
  address?: string | null;
  city?: string | null;
  pinCode?: string | null;
  phone?: string | null;
  email?: string | null;
  isActive: boolean;
};

const BASE = "/org/legal-entities";

export const listCompanyPage = (p: { limit: number; offset: number }) =>
  apiFetch<ListResult<Company>>(
    `${BASE}${buildQueryString({ ...p, sortBy: "code" })}`,
  );
/** Every further company, for pickers: a tenant has a handful. */
export const listCompanies = () =>
  listCompanyPage({ limit: 100, offset: 0 }).then((page) => page.rows);
export const createCompany = (body: Record<string, unknown>) =>
  apiFetch<Company>(BASE, { method: "POST", body });
export const updateCompany = (id: string, body: Record<string, unknown>) =>
  apiFetch<Company>(`${BASE}/${id}`, { method: "PATCH", body });
