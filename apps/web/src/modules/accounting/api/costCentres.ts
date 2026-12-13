import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult, Nature } from "./index";

export type CostCentre = {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  isActive: boolean;
};
export type CostCentreInput = {
  code?: string;
  name: string;
  parentId: string | null;
  isActive?: boolean;
};
export type CostCentreSettings = { natures: Nature[]; isDefault: boolean };
export type CostCentreShare = { costCentreId: string; minor: string };

/** The server's largest page; pickers read the whole list in one request. */
const PICKER_PAGE = 500;

export const listCostCentres = (p: { limit: number; offset: number }) =>
  apiFetch<ListResult<CostCentre>>(
    `/accounting/cost-centres${buildQueryString({ ...p, sortBy: "code", sortDir: "asc" })}`,
  );
export const listAllCostCentres = () =>
  listCostCentres({ limit: PICKER_PAGE, offset: 0 }).then((page) => page.rows);
export const createCostCentre = (body: CostCentreInput) =>
  apiFetch<CostCentre>("/accounting/cost-centres", { method: "POST", body });
export const updateCostCentre = (id: string, body: CostCentreInput) =>
  apiFetch<CostCentre>(`/accounting/cost-centres/${id}`, {
    method: "PATCH",
    body,
  });
export const deleteCostCentre = (id: string) =>
  apiFetch<unknown>(`/accounting/cost-centres/${id}`, { method: "DELETE" });
export const getCostCentreSettings = () =>
  apiFetch<CostCentreSettings>("/accounting/cost-centres/settings");
export const setCostCentreNatures = (natures: Nature[] | null) =>
  apiFetch<CostCentreSettings>("/accounting/cost-centres/settings", {
    method: "PUT",
    body: { natures },
  });
export const startCostCentresExport = () =>
  apiFetch<{ jobId: string }>("/accounting/csv/export", {
    method: "POST",
    body: { resource: "cost-centres", query: {} },
  });
export const startCostCentresImport = (csv: string) =>
  apiFetch<{ jobId: string }>("/accounting/csv/import", {
    method: "POST",
    body: { resource: "cost-centres", csv },
  });
