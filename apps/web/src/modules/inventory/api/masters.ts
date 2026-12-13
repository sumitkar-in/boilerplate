import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type {
  ItemKind,
  ItemTracking,
  WarehouseType,
} from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";

export type ListResult<T> = { rows: T[]; total: number };
export type Uom = {
  id: string;
  code: string;
  name: string;
  uqc: string | null;
  qtyScale: number;
  isActive: boolean;
};
export type Category = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  parentId: string | null;
  isActive: boolean;
  itemCount?: number;
  childCount?: number;
};
export type Item = {
  id: string;
  sku: string;
  name: string;
  alias: string | null;
  barcode: string | null;
  kind: ItemKind;
  categoryId: string | null;
  baseUomId: string;
  isStocked: boolean;
  isActive: boolean;
  description: string | null;
  tracking: ItemTracking;
  hasExpiry: boolean;
  hsnCodeId?: string | null;
  reorderLevel?: string | null;
  reorderQty?: string | null;
  taxCodeId?: string | null;
  priceIncludesTax?: boolean;
  purchasePriceMinor: string | null;
  salePriceMinor: string | null;
};

export type ItemHistoryRow = {
  id: string;
  itemId: string;
  sku: string;
  itemName: string;
  taxCodeId?: string | null;
  previousTaxCodeId?: string | null;
  priceIncludesTax?: boolean;
  fromUomId?: string;
  toUomId?: string;
  numerator?: number;
  denominator?: number;
  effectiveFrom: string;
  changedBy: string | null;
  createdAt: string;
};

export type TaxCodeOption = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
};

export type HsnCodeOption = {
  id: string;
  kind: "hsn" | "sac";
  code: string;
  description: string | null;
  taxCodeId: string | null;
  isActive: boolean;
};

export async function listTaxCodes(): Promise<TaxCodeOption[]> {
  try {
    const res = await apiFetch<ListResult<TaxCodeOption>>(
      `/accounting/tax-codes${buildQueryString({ limit: PICKER_PAGE })}`,
    );
    return res.rows;
  } catch {
    return [];
  }
}

export async function listHsnCodes(): Promise<HsnCodeOption[]> {
  try {
    const res = await apiFetch<ListResult<HsnCodeOption>>(
      `/accounting/hsn-codes${buildQueryString({ limit: PICKER_PAGE })}`,
    );
    return res.rows;
  } catch {
    return [];
  }
}

export function listItemHistory(params: {
  type: "tax" | "conversion";
  itemId?: string;
  limit?: number;
  offset?: number;
}) {
  return apiFetch<{
    type: "tax" | "conversion";
    rows: ItemHistoryRow[];
    total: number;
  }>(`/inventory/item-history${buildQueryString(params)}`);
}

/** The server's largest page: units and item groups are read in one request for pickers and name lookups. */
const PICKER_PAGE = 500;

function resource<T extends { id: string }>(name: string) {
  const base = `/inventory/${name}`;
  return {
    list: (query: ServerTableQuery) =>
      apiFetch<ListResult<T>>(`${base}${buildQueryString(query)}`),
    all: () =>
      apiFetch<ListResult<T>>(
        `${base}${buildQueryString({ limit: PICKER_PAGE })}`,
      ).then((page) => page.rows),
    create: (body: object) => apiFetch<T>(base, { method: "POST", body }),
    update: (id: string, body: object) =>
      apiFetch<T>(`${base}/${id}`, { method: "PATCH", body }),
    remove: (id: string) =>
      apiFetch<{ ok: true }>(`${base}/${id}`, { method: "DELETE" }),
  };
}
export type Resource<T extends { id: string }> = ReturnType<typeof resource<T>>;

export const uoms = resource<Uom>("uoms");
export const categories = resource<Category>("categories");
export const items = resource<Item>("items");

export type Warehouse = {
  id: string;
  code: string;
  name: string;
  branchId: string | null;
  warehouseType: WarehouseType;
  address?: string | null;
  city?: string | null;
  pinCode?: string | null;
  contactPerson?: string | null;
  phone?: string | null;
  isDefault: boolean;
  isTransit: boolean;
  isActive: boolean;
};
export const warehouses = resource<Warehouse>("warehouses");
