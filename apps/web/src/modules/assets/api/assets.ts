import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type {
  DepreciationMethod,
  DisposalMethod,
} from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";

export type ListResult<T> = { rows: T[]; total: number };

export type AssetCategory = {
  id: string;
  code: string;
  name: string;
  method: DepreciationMethod;
  usefulLifeMonths: number | null;
  salvageBp: number;
  rateBp: number | null;
  assetLedgerId: string | null;
  accumulatedLedgerId: string | null;
  expenseLedgerId: string | null;
  isActive: boolean;
};

export type Asset = {
  id: string;
  assetNo: string;
  name: string;
  categoryId: string;
  branchId: string | null;
  purchaseDate: string;
  startDate: string | null;
  costMinor: string;
  salvageMinor: string;
  depreciatedMinor: string;
  bookValueMinor: string;
  currency: string;
  status: "draft" | "active" | "disposed";
};

export type DepreciationRun = {
  id: string;
  periodEnd: string;
  totalMinor: string;
};
export type DepreciationLine = {
  assetNo: string;
  name: string;
  fromDate: string;
  toDate: string;
  amountMinor: string;
  bookValueAfterMinor: string;
};
export type CategorySummary = {
  categoryId: string;
  code: string;
  name: string;
  assets: number;
  costMinor: string;
  depreciatedMinor: string;
  bookValueMinor: string;
};
export type AssetsSettings = {
  gainLossLedgerId: string | null;
  roundingMode: string;
};

const page = (q: ServerTableQuery) => buildQueryString(q);
/** The server's largest page: a picker reads everything in one request. */
const PICKER_PAGE = 500;

export const listAssets = (q: ServerTableQuery) =>
  apiFetch<ListResult<Asset>>(`/assets${page(q)}`);
export const createAsset = (body: object) =>
  apiFetch<Asset>("/assets", { method: "POST", body });
export const capitaliseAsset = (id: string, startDate: string) =>
  apiFetch<Asset>(`/assets/${id}/capitalise`, {
    method: "POST",
    body: { startDate },
  });
export const disposeAsset = (
  id: string,
  body: {
    method: DisposalMethod;
    disposedOn: string;
    proceedsMinor?: string;
    proceedsLedgerId?: string;
    idempotencyKey: string;
  },
) =>
  apiFetch<{ gainLossMinor: string }>(`/assets/${id}/dispose`, {
    method: "POST",
    body,
  });
export const deleteAsset = (id: string) =>
  apiFetch<{ ok: true }>(`/assets/${id}`, { method: "DELETE" });

export const listCategories = (q: ServerTableQuery) =>
  apiFetch<ListResult<AssetCategory>>(`/assets/categories${page(q)}`);
export const allCategories = () =>
  apiFetch<ListResult<AssetCategory>>(
    `/assets/categories${buildQueryString({ limit: PICKER_PAGE })}`,
  ).then((r) => r.rows);
export const saveCategory = (id: string | null, body: object) =>
  id
    ? apiFetch<AssetCategory>(`/assets/categories/${id}`, {
        method: "PATCH",
        body,
      })
    : apiFetch<AssetCategory>("/assets/categories", { method: "POST", body });

export const listRuns = () =>
  apiFetch<DepreciationRun[]>("/assets/depreciation/runs");
export const runLines = (id: string) =>
  apiFetch<DepreciationLine[]>(`/assets/depreciation/runs/${id}/lines`);
export const runDepreciation = (periodEnd: string, idempotencyKey: string) =>
  apiFetch<{ totalMinor: string; assets: number }>("/assets/depreciation/run", {
    method: "POST",
    body: { periodEnd, idempotencyKey },
  });
export const getSummary = () =>
  apiFetch<CategorySummary[]>("/assets/reports/summary");
export const getSettings = () => apiFetch<AssetsSettings>("/assets/settings");
export const saveSettings = (body: Partial<AssetsSettings>) =>
  apiFetch<AssetsSettings>("/assets/settings", { method: "PUT", body });

export type LedgerOption = { id: string; code: string; name: string };
export const allLedgers = () =>
  apiFetch<ListResult<LedgerOption>>(
    `/accounting/ledgers${buildQueryString({ limit: PICKER_PAGE })}`,
  ).then((r) => r.rows);

/** The currency every asset and depreciation amount is in. */
export const getBaseCurrency = () =>
  apiFetch<{ baseCurrency: string | null }>("/accounting/settings").then(
    (r) => r.baseCurrency,
  );
