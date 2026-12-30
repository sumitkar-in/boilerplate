import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type {
  AssetAttachmentKind,
  AssetCondition,
  AssetOwnershipType,
  AssetType,
  AssetZoneType,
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
  assetType: AssetType;
  categoryId: string;
  subCategoryId: string | null;
  branchId: string | null;
  zoneId: string | null;
  uomCode: string;
  condition: AssetCondition;
  ownershipType: AssetOwnershipType;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  warrantyExpiryDate: string | null;
  custodianEmployeeId: string | null;
  latitude: string | null;
  longitude: string | null;
  description: string | null;
  purchaseDate: string;
  purchasePriceMinor: string;
  startDate: string | null;
  costMinor: string;
  salvageMinor: string;
  vendorPartyId: string | null;
  purchaseOrderNo: string | null;
  invoiceNo: string | null;
  invoiceDate: string | null;
  depreciatedMinor: string;
  bookValueMinor: string;
  method: DepreciationMethod;
  lifeMonths: number | null;
  rateBp: number | null;
  currency: string;
  status: "draft" | "active" | "disposed";
};

export type AssetSubCategory = {
  id: string;
  categoryId: string;
  code: string;
  name: string;
  isActive: boolean;
};

export type AssetZone = {
  id: string;
  branchId: string;
  parentId: string | null;
  zoneType: AssetZoneType;
  code: string;
  name: string;
  isActive: boolean;
};

export type AssetAttachment = {
  id: string;
  assetId: string;
  kind: AssetAttachmentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};

export type DepreciationRun = {
  reversedAt: string | null;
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
  depreciationApproval: boolean;
  gainLossLedgerId: string | null;
  roundingMode: string;
  autoGenerateId: boolean;
  idPrefix: string;
  idPadding: number;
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
    taxCodeId?: string;
    partyId?: string;
    hsnCode?: string;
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

export type AssetEvent = {
  id: string;
  kind: "transfer" | "maintenance" | "impairment";
  eventDate: string;
  note: string | null;
  amountMinor: string | null;
};
export const assetHistory = (id: string) =>
  Promise.all([
    apiFetch<AssetEvent[]>(`/assets/${id}/events`),
    apiFetch<
      { toDate: string; amountMinor: string; bookValueAfterMinor: string }[]
    >(`/assets/${id}/depreciation`),
  ]);
export const addAssetEvent = (
  id: string,
  kind: AssetEvent["kind"],
  body: object,
) => apiFetch(`/assets/${id}/${kind}`, { method: "POST", body });
export const listRuns = () =>
  apiFetch<DepreciationRun[]>("/assets/depreciation/runs");
export const runLines = (id: string) =>
  apiFetch<DepreciationLine[]>(`/assets/depreciation/runs/${id}/lines`);
export const runDepreciation = (periodEnd: string, idempotencyKey: string) =>
  apiFetch<{ totalMinor: string; assets: number }>("/assets/depreciation/run", {
    method: "POST",
    body: { periodEnd, idempotencyKey },
  });
export const previewDepreciation = (
  periodEnd: string,
  idempotencyKey: string,
) =>
  apiFetch<{
    totalMinor: string;
    lines: Array<{ assetNo: string; name: string; amountMinor: string }>;
  }>("/assets/depreciation/preview", {
    method: "POST",
    body: { periodEnd, idempotencyKey },
  });
export const reverseRun = (id: string) =>
  apiFetch(`/assets/depreciation/runs/${id}/reverse`, { method: "POST" });
export const getSummary = () =>
  apiFetch<CategorySummary[]>("/assets/reports/summary");
export type RunRequest = { id: string; periodEnd: string; status?: string };
export const listRunRequests = () =>
  apiFetch<RunRequest[]>("/assets/depreciation/requests");
export const requestRun = (periodEnd: string, idempotencyKey: string) =>
  apiFetch("/assets/depreciation/requests", {
    method: "POST",
    body: { periodEnd, idempotencyKey },
  });
export const postRunRequest = (id: string) =>
  apiFetch(`/assets/depreciation/requests/${id}/post`, { method: "POST" });
export const getSettings = () => apiFetch<AssetsSettings>("/assets/settings");
export const saveSettings = (body: Partial<AssetsSettings>) =>
  apiFetch<AssetsSettings>("/assets/settings", { method: "PUT", body });

export type LedgerOption = { id: string; code: string; name: string };
export type PickOption = { id: string; code: string; name: string };
export const allTaxCodes = () =>
  apiFetch<ListResult<PickOption>>(
    `/accounting/tax-codes${buildQueryString({ limit: PICKER_PAGE })}`,
  ).then((r) => r.rows);
export const allParties = () =>
  apiFetch<ListResult<PickOption>>(
    `/accounting/parties${buildQueryString({ limit: PICKER_PAGE, sortBy: "code" })}`,
  ).then((r) => r.rows);

export const allLedgers = () =>
  apiFetch<ListResult<LedgerOption>>(
    `/accounting/ledgers${buildQueryString({ limit: PICKER_PAGE })}`,
  ).then((r) => r.rows);

/** The currency every asset and depreciation amount is in. */
export const getBaseCurrency = () =>
  apiFetch<{ baseCurrency: string | null }>("/accounting/settings").then(
    (r) => r.baseCurrency,
  );

export type RefOption = { id: string; name: string; code?: string };

export const allSubCategories = (categoryId?: string) =>
  apiFetch<AssetSubCategory[]>(
    `/assets/sub-categories${categoryId ? `?categoryId=${encodeURIComponent(categoryId)}` : ""}`,
  );
export const allZones = (branchId?: string) =>
  apiFetch<AssetZone[]>(
    `/assets/zones${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`,
  );
export const saveZone = (id: string | null, body: object) =>
  id
    ? apiFetch<AssetZone>(`/assets/zones/${id}`, { method: "PATCH", body })
    : apiFetch<AssetZone>("/assets/zones", { method: "POST", body });
export const deleteZone = (id: string) =>
  apiFetch<{ ok: true }>(`/assets/zones/${id}`, { method: "DELETE" });
export type BranchLocation = {
  id: string;
  code: string;
  name: string;
  branchType?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pinCode?: string | null;
  phone?: string | null;
  email?: string | null;
  managerName?: string | null;
  isActive?: boolean;
};

export const allBranches = () =>
  apiFetch<ListResult<BranchLocation>>(
    `/org/branches${buildQueryString({ limit: PICKER_PAGE })}`,
  )
    .then((r) => r.rows)
    .catch(() => [] as BranchLocation[]);

export const saveBranch = (id: string | null, body: object) =>
  id
    ? apiFetch<BranchLocation>(`/org/branches/${id}`, {
        method: "PATCH",
        body,
      })
    : apiFetch<BranchLocation>("/org/branches", { method: "POST", body });
export const allVendors = () =>
  apiFetch<ListResult<RefOption>>(
    `/accounting/parties${buildQueryString({ limit: PICKER_PAGE })}`,
  )
    .then((r) => r.rows)
    .catch(() => [] as RefOption[]);
export const allEmployees = () =>
  apiFetch<ListResult<RefOption>>(
    `/employees${buildQueryString({ limit: PICKER_PAGE })}`,
  )
    .then((r) => r.rows)
    .catch(() => [] as RefOption[]);

export async function uploadAssetAttachment(
  assetId: string,
  kind: AssetAttachmentKind,
  file: File,
): Promise<AssetAttachment> {
  const form = new FormData();
  form.append("file", file);
  return apiFetch<AssetAttachment>(
    `/assets/${assetId}/attachments?kind=${kind}`,
    {
      method: "POST",
      body: form,
    },
  );
}
